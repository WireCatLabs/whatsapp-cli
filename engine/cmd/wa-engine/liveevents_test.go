package main

import (
	"context"
	"encoding/json"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
)

func eventEngine(t *testing.T, path string) (*engine, *lockedBuffer) {
	t.Helper()
	kept, err := openLiveEvents(context.Background(), openTestDB(t, path), false)
	if err != nil {
		t.Fatal(err)
	}
	ctx, stop := context.WithCancel(context.Background())
	t.Cleanup(stop)
	var out lockedBuffer
	return &engine{ctx: ctx, stop: stop, out: newWire(&out), conv: &converter{}, events: kept}, &out
}

func readReceipt(ids ...types.MessageID) *events.Receipt {
	chat := types.NewJID("100000000000002", types.HiddenUserServer)
	return &events.Receipt{MessageSource: types.MessageSource{Chat: chat, Sender: chat}, MessageIDs: ids,
		Timestamp: time.Unix(1_790_000_000, 0), Type: types.ReceiptTypeRead}
}

// handedOn reads the message and `kept` ids of the receipts that went out.
func handedOn(t *testing.T, out *lockedBuffer) (ids []string, kept []int64) {
	t.Helper()
	for line := range strings.Lines(out.String()) {
		var event struct {
			Receipt struct{ ID string }
			Kept    int64
		}
		if err := json.Unmarshal([]byte(line), &event); err != nil {
			t.Fatal(err)
		}
		ids, kept = append(ids, event.Receipt.ID), append(kept, event.Kept)
	}
	return ids, kept
}

func TestALiveEventTheCLINeverSavedIsHandedOnByTheNextRun(t *testing.T) {
	path := filepath.Join(t.TempDir(), "private.db")
	first, out := eventEngine(t, path)
	if !first.handleReporting(readReceipt("A1", "A2", "A3")) {
		t.Fatal("a kept event was left unacknowledged")
	}
	_, kept := handedOn(t, out)
	first.eventSaved(kept[1], true)
	first.eventSaved(kept[2], false)

	next, again := eventEngine(t, path)
	next.replayEvents(0)
	ids, keptAgain := handedOn(t, again)
	if !slices.Equal(ids, []string{"A1", "A3"}) {
		t.Fatalf("the next run handed on %v, want what was not saved, in order", ids)
	}
	for _, id := range keptAgain {
		next.eventSaved(id, true)
	}
	if waiting, err := next.events.waiting(context.Background(), 0); err != nil || len(waiting) != 0 {
		t.Fatalf("saved events still wait: %v, %v", waiting, err)
	}
}

func TestALiveEventThatCannotBeKeptIsHandedOnAndLeftUnacknowledged(t *testing.T) {
	e, out := eventEngine(t, filepath.Join(t.TempDir(), "private.db"))
	e.events.db.Close()
	if e.handleReporting(readReceipt("A1")) {
		t.Error("whatsmeow was told to acknowledge an event nothing keeps")
	}
	if ids, kept := handedOn(t, out); !slices.Equal(ids, []string{"A1"}) || kept[0] != 0 {
		t.Errorf("went out as %s", out.String())
	}
}

func waitForHanded(t *testing.T, out *lockedBuffer, count int) (ids []string, kept []int64) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for {
		ids, kept = handedOn(t, out)
		if len(ids) >= count {
			return ids, kept
		}
		if time.Now().After(deadline) {
			t.Fatalf("handed on %v, want %d", ids, count)
		}
		time.Sleep(time.Millisecond)
	}
}

func TestAnUnsavedLiveEventIsHandedOnAgainForAsLongAsTheRunLives(t *testing.T) {
	eventRetryAfter = time.Microsecond
	t.Cleanup(func() { eventRetryAfter = 30 * time.Second })
	e, out := eventEngine(t, filepath.Join(t.TempDir(), "private.db"))
	e.handleReporting(readReceipt("A1"))
	for handed := 1; handed <= 12; handed++ {
		_, kept := waitForHanded(t, out, handed)
		e.eventSaved(kept[0], false)
	}
	waitForHanded(t, out, 13)
}

func TestTheWaitBeforeARetryGrowsToAnHour(t *testing.T) {
	for attempts, want := range map[int]time.Duration{1: 30 * time.Second, 2: time.Minute, 7: 32 * time.Minute,
		8: time.Hour, 5000: time.Hour} {
		if got := eventRetryWait(attempts); got != want {
			t.Errorf("after %d failures waits %s, want %s", attempts, got, want)
		}
	}
}

func TestAStoredEventFollowsAnEarlierOneAboutTheSameMessageThatIsRetried(t *testing.T) {
	eventRetryAfter = time.Millisecond
	t.Cleanup(func() { eventRetryAfter = 30 * time.Second })
	e, out := eventEngine(t, filepath.Join(t.TempDir(), "private.db"))
	chat := "100000000000002@lid"
	e.emit(eventLine("message", waMessage{ID: "M1", Chat: chat}))
	e.emit(deletedLine(chat, "M1"))
	e.emit(deletedLine(chat, "M2"))
	_, kept := handedOn(t, out)
	e.eventSaved(kept[1], true)
	e.eventSaved(kept[2], true)
	e.eventSaved(kept[0], false)

	if _, again := waitForHanded(t, out, 5); !slices.Equal(again[3:], []int64{kept[0], kept[1]}) {
		t.Fatalf("handed on %v again, want the message and then its deletion", again[3:])
	}
	e.eventSaved(kept[1], true)
	e.eventSaved(kept[0], true)
	if waiting, err := e.events.waiting(context.Background(), 0); err != nil || len(waiting) != 0 {
		t.Errorf("still waits: %v, %v", waiting, err)
	}
}

func TestEachKindOfLiveEventNamesItsMessage(t *testing.T) {
	const chat = "100000000000002@lid"
	for _, line := range []map[string]any{
		eventLine("message", waMessage{ID: "M1", Chat: chat}), eventLine("edit", waMessage{ID: "M1", Chat: chat}),
		eventLine("vote", waVote{Chat: chat, Message: "M1"}), eventLine("reaction", waReaction{Chat: chat, Message: "M1"}),
		eventLine("receipt", waReceipt{Chat: chat, ID: "M1"}), deletedLine(chat, "M1"), starredLine(chat, "M1", true),
	} {
		text, _ := json.Marshal(line)
		if about, err := aboutOf(text); err != nil || about != chat+" M1" {
			t.Errorf("%s is about %q, %v", line["event"], about, err)
		}
	}
}

// The CLI's last answers reach the engine after it was asked to close.
func TestALiveEventSavedWhileTheEngineStopsIsNotHandedOnAgain(t *testing.T) {
	e, out := eventEngine(t, filepath.Join(t.TempDir(), "private.db"))
	e.handleReporting(readReceipt("A1"))
	_, kept := handedOn(t, out)
	e.stop()
	e.eventSaved(kept[0], true)
	if waiting, err := e.events.waiting(context.Background(), 0); err != nil || len(waiting) != 0 {
		t.Errorf("still waits: %v, %v", waiting, err)
	}
}

func TestAnOldLiveEventIsTriedOnceMoreBeforeItIsDropped(t *testing.T) {
	path := filepath.Join(t.TempDir(), "private.db")
	e, _ := eventEngine(t, path)
	e.handleReporting(readReceipt("OLD"))
	if _, err := e.events.db.Exec(`UPDATE wa_live_events SET received_at = ?`,
		time.Now().Add(-eventsKeptFor-time.Hour).Unix()); err != nil {
		t.Fatal(err)
	}
	next, out := eventEngine(t, path)
	next.replayEvents(0)
	ids, kept := handedOn(t, out)
	if !slices.Equal(ids, []string{"OLD"}) {
		t.Fatalf("handed on %v", ids)
	}
	next.eventSaved(kept[0], false)
	if waiting, _ := next.events.waiting(context.Background(), 0); len(waiting) != 0 {
		t.Error("an old event the CLI cannot store is still kept")
	}
}

func TestANewLinkDropsTheOldLinksLiveEvents(t *testing.T) {
	e, _ := eventEngine(t, filepath.Join(t.TempDir(), "private.db"))
	e.handleReporting(readReceipt("A1"))
	relinked, err := openLiveEvents(context.Background(), e.events.db, true)
	if err != nil {
		t.Fatal(err)
	}
	if waiting, _ := relinked.waiting(context.Background(), 0); len(waiting) != 0 {
		t.Error("a new link hands on the old link's events")
	}
}

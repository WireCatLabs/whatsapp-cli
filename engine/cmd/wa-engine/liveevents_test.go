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

func TestAnUnsavedLiveEventIsHandedOnAgainInTheSameRunAFewTimes(t *testing.T) {
	eventRetryAfter = time.Millisecond
	t.Cleanup(func() { eventRetryAfter = 30 * time.Second })
	e, out := eventEngine(t, filepath.Join(t.TempDir(), "private.db"))
	e.handleReporting(readReceipt("A1"))
	_, kept := handedOn(t, out)
	for handed := 1; handed <= eventRetries; handed++ {
		e.eventSaved(kept[0], false)
		deadline := time.Now().Add(5 * time.Second)
		for ids, _ := handedOn(t, out); len(ids) != handed+1; ids, _ = handedOn(t, out) {
			if time.Now().After(deadline) {
				t.Fatalf("handed on %d times after %d failures", len(ids), handed)
			}
			time.Sleep(time.Millisecond)
		}
	}
	e.eventSaved(kept[0], false)
	time.Sleep(50 * time.Millisecond)
	if ids, _ := handedOn(t, out); len(ids) != eventRetries+1 {
		t.Errorf("handed on %d times, want the retries to stop", len(ids))
	}
	if waiting, _ := e.events.waiting(context.Background(), 0); len(waiting) != 1 {
		t.Error("the event does not wait for the next run")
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

func TestALiveEventOlderThanWhatsAppKeepsOneOrFromAnotherLinkIsDropped(t *testing.T) {
	path := filepath.Join(t.TempDir(), "private.db")
	e, _ := eventEngine(t, path)
	e.handleReporting(readReceipt("OLD", "NEW"))
	if _, err := e.events.db.Exec(`UPDATE wa_live_events SET received_at = ? WHERE id = 1`,
		time.Now().Add(-eventsKeptFor-time.Hour).Unix()); err != nil {
		t.Fatal(err)
	}
	next, out := eventEngine(t, path)
	next.replayEvents(0)
	if ids, _ := handedOn(t, out); !slices.Equal(ids, []string{"NEW"}) {
		t.Errorf("handed on %v", ids)
	}
	relinked, err := openLiveEvents(context.Background(), next.events.db, true)
	if err != nil {
		t.Fatal(err)
	}
	if waiting, _ := relinked.waiting(context.Background(), 0); len(waiting) != 0 {
		t.Error("a new link hands on the old link's events")
	}
}

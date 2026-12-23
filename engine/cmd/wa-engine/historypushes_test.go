package main

import (
	"compress/zlib"
	"context"
	"fmt"
	"io"
	"net"
	"net/http"
	"path/filepath"
	"sync/atomic"
	"testing"
	"time"

	"go.mau.fi/whatsmeow"
	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/proto/waHistorySync"
	"go.mau.fi/whatsmeow/types/events"
	"google.golang.org/protobuf/proto"
)

func pushEngine(t *testing.T, path string, listening bool, fetch func() error) (*engine, *atomic.Int32) {
	t.Helper()
	pushes, err := openHistoryPushes(context.Background(), openTestDB(t, path), false)
	if err != nil {
		t.Fatal(err)
	}
	e, _ := followingEngine(&fakeFollows{})
	var delivered atomic.Int32
	e.pushes, e.listening = pushes, listening
	e.downloads = newHistoryDownloads(
		func(context.Context, *waE2E.HistorySyncNotification) (*waHistorySync.HistorySync, error) {
			if err := fetch(); err != nil {
				return nil, err
			}
			return &waHistorySync.HistorySync{}, nil
		},
		func(context.Context, string, *events.HistorySync) { delivered.Add(1) },
	)
	e.downloads.after = e.pushHanded
	return e, &delivered
}

func fullChunk(order uint32) *waE2E.HistorySyncNotification {
	return &waE2E.HistorySyncNotification{SyncType: waE2E.HistorySyncType_FULL.Enum(), ChunkOrder: proto.Uint32(order),
		Progress: proto.Uint32(40), DirectPath: proto.String("/v/t62/fake")}
}

func pushRow(t *testing.T, e *engine, id string) (handed, failed bool, attempts int) {
	t.Helper()
	var handedAt, failedAt *int64
	if err := e.pushes.db.QueryRow(`SELECT handed_at, failed_at, attempts FROM wa_history_pushes WHERE id = ?`, id).
		Scan(&handedAt, &failedAt, &attempts); err != nil {
		t.Fatal(err)
	}
	return handedAt != nil, failedAt != nil, attempts
}

func TestARunThatIsNotListeningKeepsAPushForServeToHandOn(t *testing.T) {
	path := filepath.Join(t.TempDir(), "private.db")
	oneShot, delivered := pushEngine(t, path, false, func() error { return nil })
	oneShot.historyPush("PUSH1", fullChunk(3))
	if !oneShot.downloads.settled(time.Second) || delivered.Load() != 0 {
		t.Fatal("a run that is not listening downloaded the push")
	}
	if handed, _, _ := pushRow(t, oneShot, "PUSH1"); handed {
		t.Fatal("kept push marked handed")
	}

	serve, served := pushEngine(t, path, true, func() error { return nil })
	serve.replayHistoryPushes()
	if !serve.downloads.settled(time.Second) || served.Load() != 1 {
		t.Fatalf("serve handed on %d kept pushes, want 1", served.Load())
	}
	if handed, _, _ := pushRow(t, serve, "PUSH1"); handed {
		t.Fatal("a push was marked handed before the CLI said it is stored")
	}
	serve.historySaved("PUSH1", true)
	if handed, _, _ := pushRow(t, serve, "PUSH1"); !handed {
		t.Fatal("the stored push is not marked")
	}
	if len(serve.pushes.waiting(context.Background())) != 0 {
		t.Fatal("a stored push still waits")
	}
}

func TestAPushTheCLICouldNotStoreWaitsForTheNextServe(t *testing.T) {
	path := filepath.Join(t.TempDir(), "private.db")
	serve, _ := pushEngine(t, path, true, func() error { return nil })
	serve.historyPush("PUSH1", fullChunk(4))
	serve.downloads.settled(time.Second)
	serve.historySaved("PUSH1", false)
	if len(serve.pushes.waiting(context.Background())) != 1 {
		t.Fatal("a push the store did not take is no longer kept")
	}

	next, delivered := pushEngine(t, path, true, func() error { return nil })
	next.replayHistoryPushes()
	if !next.downloads.settled(time.Second) || delivered.Load() != 1 {
		t.Fatalf("the next serve handed it on %d times, want 1", delivered.Load())
	}
}

func TestAnyRunDownloadsTheOnDemandAnswerItAskedFor(t *testing.T) {
	e, delivered := pushEngine(t, filepath.Join(t.TempDir(), "private.db"), false, func() error { return nil })
	e.historyPush("ASK1", &waE2E.HistorySyncNotification{SyncType: waE2E.HistorySyncType_ON_DEMAND.Enum()})
	if !e.downloads.settled(time.Second) || delivered.Load() != 1 {
		t.Fatal("the on-demand answer was not downloaded")
	}
}

func TestAPushAnnouncedAgainIsDownloadedOnce(t *testing.T) {
	e, delivered := pushEngine(t, filepath.Join(t.TempDir(), "private.db"), true, func() error { return nil })
	e.historyPush("PUSH1", fullChunk(1))
	e.historyPush("PUSH1", fullChunk(1))
	e.replayHistoryPushes()
	if !e.downloads.settled(time.Second) || delivered.Load() != 1 {
		t.Fatalf("downloaded %d times, want 1", delivered.Load())
	}
}

func TestOnlyAPushWhoseFileIsLostIsGivenUp(t *testing.T) {
	cases := []struct {
		name    string
		err     error
		givenUp bool
	}{
		{"no such host", &net.DNSError{Err: "no such host", Name: "mmg.whatsapp.net", IsTemporary: true}, false},
		{"not connected", whatsmeow.ErrNotConnected, false},
		{"a 503", whatsmeow.DownloadHTTPError{Response: &http.Response{StatusCode: 503}}, false},
		{"a proxy's own page", whatsmeow.ErrInvalidMediaEncSHA256, false},
		{"a cut answer", io.ErrUnexpectedEOF, false},
		{"refused", whatsmeow.ErrMediaDownloadFailedWith403, true},
		{"not found", whatsmeow.ErrMediaDownloadFailedWith404, true},
		{"gone", whatsmeow.ErrMediaDownloadFailedWith410, true},
		{"damaged inside", whatsmeow.ErrInvalidMediaSHA256, true},
		{"not compressed", zlib.ErrHeader, true},
		{"not a history", proto.Error, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			e, _ := pushEngine(t, filepath.Join(t.TempDir(), "private.db"), true, func() error {
				return fmt.Errorf("failed to download: %w", tc.err)
			})
			e.historyPush("PUSH1", fullChunk(1))
			for range pushAttempts {
				e.downloads.settled(time.Second)
				e.replayHistoryPushes()
			}
			e.downloads.settled(time.Second)
			_, failed, _ := pushRow(t, e, "PUSH1")
			if failed != tc.givenUp || (len(e.pushes.waiting(context.Background())) == 0) != tc.givenUp {
				t.Fatalf("given up=%v, want %v", failed, tc.givenUp)
			}
		})
	}
}

func TestAPushIsDownloadedOnceTheMediaHostAnswersAgain(t *testing.T) {
	saved := pushRetryAfter
	t.Cleanup(func() { pushRetryAfter = saved })
	pushRetryAfter = time.Millisecond
	var tries atomic.Int32
	e, delivered := pushEngine(t, filepath.Join(t.TempDir(), "private.db"), true, func() error {
		if tries.Add(1) <= pushAttempts+1 {
			return &net.DNSError{Err: "no such host", IsTemporary: true}
		}
		return nil
	})
	e.historyPush("PUSH1", fullChunk(1))
	for deadline := time.Now().Add(5 * time.Second); delivered.Load() == 0 && time.Now().Before(deadline); {
		time.Sleep(time.Millisecond)
	}
	if delivered.Load() != 1 {
		t.Fatalf("handed on %d times after %d tries, want 1", delivered.Load(), tries.Load())
	}
}

func TestAPushTheCLICouldNotStoreIsHandedOnAtTheNextConnection(t *testing.T) {
	e, delivered := pushEngine(t, filepath.Join(t.TempDir(), "private.db"), true, func() error { return nil })
	e.historyPush("PUSH1", fullChunk(1))
	e.downloads.settled(time.Second)
	e.historySaved("PUSH1", false)
	e.replayHistoryPushes()
	if !e.downloads.settled(time.Second) || delivered.Load() != 2 {
		t.Fatalf("handed on %d times, want 2", delivered.Load())
	}
}

func TestAPushStillDownloadingAtCloseWaitsForTheNextListeningRun(t *testing.T) {
	path := filepath.Join(t.TempDir(), "private.db")
	release := make(chan struct{})
	e, delivered := pushEngine(t, path, true, func() error { <-release; return nil })
	e.historyPush("PUSH1", fullChunk(2))
	e.downloads.closing.Store(true)
	close(release)
	e.downloads.settled(time.Second)
	if delivered.Load() != 0 {
		t.Fatal("a push was handed on while closing, with nobody listening")
	}
	if len(e.pushes.waiting(context.Background())) != 1 {
		t.Fatal("the push does not wait for the next run")
	}
}

func TestAPushThatCannotBeKeptIsLeftUnacknowledged(t *testing.T) {
	e, _ := pushEngine(t, filepath.Join(t.TempDir(), "private.db"), true, func() error { return nil })
	e.pushes.db.Close()
	evt := incoming(selfPN, selfPN, &waE2E.Message{ProtocolMessage: &waE2E.ProtocolMessage{
		HistorySyncNotification: fullChunk(1),
	}})
	evt.Info.IsFromMe = true
	if e.handleReporting(evt) {
		t.Fatal("reported success for a push that was not kept")
	}
}

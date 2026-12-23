package main

import (
	"cmp"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"os"
	"time"
)

// liveEvents keeps each live event from before whatsmeow acknowledges it until the CLI says it is stored:
// WhatsApp delivers an acknowledged event no more, and the CLI's store may be locked, or the CLI gone, by then.
type liveEvents struct{ db *sql.DB }

// WhatsApp's own servers hold an undelivered event as long (whatsmeow, DeleteOldBufferedHashes). An older event is
// dropped once the CLI fails on it again, never untried.
const eventsKeptFor = 14 * 24 * time.Hour

// An event not stored is handed on again after this long, then after twice as long each time, up to the longest wait.
var eventRetryAfter = 30 * time.Second

const eventRetryLongest = time.Hour

func openLiveEvents(ctx context.Context, db *sql.DB, unlinked bool) (*liveEvents, error) {
	// AUTOINCREMENT: a late answer for a dropped event must never name a newer one.
	if _, err := db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS wa_live_events (
		id INTEGER PRIMARY KEY AUTOINCREMENT, received_at INTEGER NOT NULL, about TEXT NOT NULL, line TEXT NOT NULL,
		attempts INTEGER NOT NULL DEFAULT 0, stored INTEGER NOT NULL DEFAULT 0)`); err != nil {
		return nil, err
	}
	if unlinked {
		if _, err := db.ExecContext(ctx, `DELETE FROM wa_live_events`); err != nil {
			return nil, err
		}
	}
	return &liveEvents{db: db}, nil
}

// aboutOf names the message a line is about, or the chat of a chat event.
func aboutOf(line []byte) (string, error) {
	type ref struct{ Chat, ID, Message string }
	var event struct {
		Chat, ID                                 string
		Message, Vote, Reaction, Receipt, Change ref
	}
	if err := json.Unmarshal(line, &event); err != nil {
		return "", err
	}
	about := event.Chat + " " + event.ID
	for _, one := range []ref{event.Message, event.Vote, event.Reaction, event.Receipt, event.Change} {
		if one.Chat != "" {
			about = one.Chat + " " + cmp.Or(one.Message, one.ID)
		}
	}
	return about, nil
}

func (l *liveEvents) keep(ctx context.Context, line map[string]any) (int64, error) {
	text, err := json.Marshal(line)
	if err != nil {
		return 0, err
	}
	about, err := aboutOf(text)
	if err != nil {
		return 0, err
	}
	row, err := l.db.ExecContext(ctx, `INSERT INTO wa_live_events (received_at, about, line) VALUES (?, ?, ?)`,
		time.Now().Unix(), about, string(text))
	if err != nil {
		return 0, err
	}
	return row.LastInsertId()
}

// stored marks an event done. Its row stays while an earlier event about the same message is not stored: that one is
// handed on again later, and a deletion or an edit already stored must then come after it once more.
func (l *liveEvents) stored(ctx context.Context, id int64) {
	_, _ = l.db.ExecContext(ctx, `UPDATE wa_live_events SET stored = 1 WHERE id = ?`, id)
	_, _ = l.db.ExecContext(ctx, `DELETE FROM wa_live_events WHERE stored = 1 AND
		about = (SELECT about FROM wa_live_events WHERE id = ?) AND id < COALESCE(
			(SELECT MIN(waiting.id) FROM wa_live_events waiting WHERE waiting.stored = 0 AND
				waiting.about = wa_live_events.about), 9223372036854775807)`, id)
}

func (l *liveEvents) failed(ctx context.Context, id int64) (attempts int, receivedAt int64, err error) {
	err = l.db.QueryRowContext(ctx, `UPDATE wa_live_events SET attempts = attempts + 1 WHERE id = ?
		RETURNING attempts, received_at`, id).Scan(&attempts, &receivedAt)
	return attempts, receivedAt, err
}

type keptEvent struct {
	id   int64
	line map[string]any
}

// waiting is every kept event in arrival order, or the one with id `from` and those after it about the same message.
func (l *liveEvents) waiting(ctx context.Context, from int64) ([]keptEvent, error) {
	rows, err := l.db.QueryContext(ctx, `SELECT id, line FROM wa_live_events WHERE ? = 0 OR
		(id >= ? AND about = (SELECT about FROM wa_live_events WHERE id = ?)) ORDER BY id`, from, from, from)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []keptEvent
	for rows.Next() {
		var kept keptEvent
		var text []byte
		if err := rows.Scan(&kept.id, &text); err != nil {
			return out, err
		}
		if err := json.Unmarshal(text, &kept.line); err != nil {
			return out, err
		}
		out = append(out, kept)
	}
	return out, rows.Err()
}

// emit hands a live event on once it is kept. It answers false when it could not be kept: whatsmeow then leaves it
// unacknowledged (handleReporting), and WhatsApp delivers it again.
func (e *engine) emit(line map[string]any) bool {
	if e.events == nil {
		e.out.send(line)
		return true
	}
	id, err := e.events.keep(e.ctx, line)
	if err != nil {
		fmt.Fprintln(os.Stderr, "wa-engine: cannot keep a live event in the device store")
	} else {
		line["kept"] = id
	}
	e.out.send(line)
	return err == nil
}

// replayEvents hands on again what no run has stored: every kept event, or the one with id `from` and
// those that must follow it.
func (e *engine) replayEvents(from int64) {
	if e.events == nil {
		return
	}
	waiting, err := e.events.waiting(e.ctx, from)
	if err != nil && e.ctx.Err() == nil {
		fmt.Fprintln(os.Stderr, "wa-engine: cannot read the kept live events; the next run hands them on")
	}
	for _, kept := range waiting {
		kept.line["kept"] = kept.id
		e.out.send(kept.line)
	}
}

// eventSaved is the CLI's answer for a kept event. The last answers may arrive while the engine stops.
func (e *engine) eventSaved(id int64, saved bool) {
	if e.events == nil {
		return
	}
	ctx := context.WithoutCancel(e.ctx)
	if saved {
		e.events.stored(ctx, id)
		return
	}
	attempts, receivedAt, err := e.events.failed(ctx, id)
	if err != nil {
		return
	}
	if time.Since(time.Unix(receivedAt, 0)) > eventsKeptFor {
		fmt.Fprintln(os.Stderr, "wa-engine: a live event could not be stored for 14 days and is dropped")
		e.events.stored(ctx, id)
		return
	}
	time.AfterFunc(eventRetryWait(attempts), func() { e.replayEvents(id) })
}

func eventRetryWait(attempts int) time.Duration {
	return min(eventRetryAfter<<min(attempts-1, 10), eventRetryLongest)
}

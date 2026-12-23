package main

import (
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

// WhatsApp's own servers hold an undelivered event as long (whatsmeow, DeleteOldBufferedHashes). An event the CLI can
// never take is dropped then.
const eventsKeptFor = 14 * 24 * time.Hour

// An event not stored is handed on again this many times by the run that received it; after that, once by each later run.
const eventRetries = 5

var eventRetryAfter = 30 * time.Second

func openLiveEvents(ctx context.Context, db *sql.DB, unlinked bool) (*liveEvents, error) {
	// AUTOINCREMENT: a late answer for a dropped event must never name a newer one.
	if _, err := db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS wa_live_events (
		id INTEGER PRIMARY KEY AUTOINCREMENT, received_at INTEGER NOT NULL, line TEXT NOT NULL,
		attempts INTEGER NOT NULL DEFAULT 0)`); err != nil {
		return nil, err
	}
	if _, err := db.ExecContext(ctx, `DELETE FROM wa_live_events WHERE ? OR received_at < ?`,
		unlinked, time.Now().Add(-eventsKeptFor).Unix()); err != nil {
		return nil, err
	}
	return &liveEvents{db: db}, nil
}

func (l *liveEvents) keep(ctx context.Context, line map[string]any) (int64, error) {
	text, err := json.Marshal(line)
	if err != nil {
		return 0, err
	}
	row, err := l.db.ExecContext(ctx, `INSERT INTO wa_live_events (received_at, line) VALUES (?, ?)`,
		time.Now().Unix(), string(text))
	if err != nil {
		return 0, err
	}
	return row.LastInsertId()
}

func (l *liveEvents) stored(ctx context.Context, id int64) {
	_, _ = l.db.ExecContext(ctx, `DELETE FROM wa_live_events WHERE id = ?`, id)
}

func (l *liveEvents) failed(ctx context.Context, id int64) (attempts int, err error) {
	err = l.db.QueryRowContext(ctx,
		`UPDATE wa_live_events SET attempts = attempts + 1 WHERE id = ? RETURNING attempts`, id).Scan(&attempts)
	return attempts, err
}

type keptEvent struct {
	id   int64
	line map[string]any
}

// waiting is every kept event, or the one with id `only`, in arrival order.
func (l *liveEvents) waiting(ctx context.Context, only int64) ([]keptEvent, error) {
	rows, err := l.db.QueryContext(ctx,
		`SELECT id, line FROM wa_live_events WHERE ? = 0 OR id = ? ORDER BY id`, only, only)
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

// replayEvents hands on again what no run has stored: every kept event, or the one with id `only`.
func (e *engine) replayEvents(only int64) {
	if e.events == nil {
		return
	}
	waiting, err := e.events.waiting(e.ctx, only)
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
	if attempts, err := e.events.failed(ctx, id); err == nil && attempts <= eventRetries {
		time.AfterFunc(eventRetryAfter, func() { e.replayEvents(id) })
	}
}

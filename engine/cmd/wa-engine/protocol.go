package main

import (
	"encoding/json"
	"io"
	"sync"
	"time"
)

// protocol must equal PROTOCOL in src/engine/contract.ts; the adapter refuses any other.
const protocol = 48

type hello struct {
	Protocol int     `json:"protocol"`
	Engine   string  `json:"engine"`
	Version  string  `json:"version"`
	Self     *string `json:"self"`
}

type request struct {
	ID      int    `json:"id"`
	Op      string `json:"op"`
	JID     string `json:"jid,omitempty"`
	Method  string `json:"method,omitempty"`
	Phone   string `json:"phone,omitempty"`
	Chat    string `json:"chat,omitempty"`
	Text    string `json:"text,omitempty"`
	SendID  string `json:"sendId,omitempty"`
	ReplyTo string `json:"replyTo,omitempty"`
	Quote   *quote `json:"quote,omitempty"`
	// A message the account already has: edit, revoke, react, read, star.
	Message string  `json:"message,omitempty"`
	FromMe  bool    `json:"fromMe,omitempty"`
	Sender  string  `json:"sender,omitempty"`
	Emoji   *string `json:"emoji,omitempty"`
	// pin: how many seconds it lasts; 0 is the default.
	Duration uint32 `json:"duration,omitempty"`
	// historySaved: the kept push, and whether the CLI stored it.
	Push  string `json:"push,omitempty"`
	Kept  int64  `json:"kept,omitempty"`
	Saved bool   `json:"saved,omitempty"`

	// older: when the anchor message was sent, and how many before it. deleteChat, clearChat, archiveChat,
	// unarchiveChat, markChatRead, markChatUnread: when the message the patch is bounded by was sent. deleteForMe: when
	// the message was sent.
	Timestamp string `json:"timestamp,omitempty"`
	Count     int    `json:"count,omitempty"`

	// Files: sendMedia, sendAlbum, download, forward.
	File       *waUpload     `json:"file,omitempty"`
	Files      []waUpload    `json:"files,omitempty"`
	Attachment *waAttachment `json:"attachment,omitempty"`
	Path       string        `json:"path,omitempty"`

	contactFields
	groupFields
	pollFields
	privacyFields
	settingsFields
	channelFields
	storedChatsFields
}

// failure carries a code from the contract's closed list and fixed wording: never a JID, a name or anything typed.
type failure struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

func (f *failure) Error() string { return f.Message }

// refusal is a failure as the wire carries it: for the few an agent recovers from differently than its code says, a
// reason from the list in src/engine/contract.ts.
type refusal struct {
	failure
	Reason string `json:"reason,omitempty"`
	// When a temporary ban ends, if WhatsApp said: the CLI holds writes until then.
	Until string `json:"until,omitempty"`
}

func because(reason, code, message string) *refusal {
	return &refusal{failure: failure{code, message}, Reason: reason}
}

type waChat struct {
	JID  string  `json:"jid"`
	Name *string `json:"name"`
	Kind string  `json:"kind"`
	// Left out when the source does not say, so the store keeps what it holds. Name and Participants are always sent:
	// a full push with neither clears a stale one. Only a notice (communities.go, chatstate.go) leaves them out.
	Unread        *int    `json:"unread,omitempty"`
	LastMessageAt *string `json:"lastMessageAt,omitempty"`
	Participants  *int    `json:"participants"`
	Archived      *bool   `json:"archived,omitempty"`
	Muted         *bool   `json:"muted,omitempty"`
	// Only with Muted true; left out for a mute for good.
	MutedUntil   *string `json:"mutedUntil,omitempty"`
	MarkedUnread *bool   `json:"markedUnread,omitempty"`
	// Parent is the community a group is linked to; Community marks a community itself.
	Parent    parentField `json:"parent,omitzero"`
	Community bool        `json:"community,omitempty"`
	// "left" or "member" only where WhatsApp told the engine the owner left, was removed or was added back
	// (membership.go).
	Membership string `json:"membershipState,omitempty"`

	notice bool
}

type waContact struct {
	JID  string  `json:"jid"`
	Name *string `json:"name"`
}

type waMessage struct {
	Thread     string  `json:"thread,omitempty"`
	ID         string  `json:"id"`
	Chat       string  `json:"chat"`
	Sender     *string `json:"sender"`
	SenderName *string `json:"senderName"`
	FromMe     bool    `json:"fromMe"`
	Timestamp  string  `json:"timestamp"`
	EditedAt   *string `json:"editedAt"`
	Text       string  `json:"text"`
	ReplyTo    *string `json:"replyTo"`

	Attachments []waAttachment `json:"attachments,omitempty"`
	Poll        *waPoll        `json:"poll,omitempty"`
	// Only ever true: a push can be older than a star the phone took off since, and an absent flag keeps the stored one.
	Starred *bool `json:"starred,omitempty"`
	// A channel post's number on WhatsApp's servers, which reads count back from.
	ServerID *int64  `json:"serverId,omitempty"`
	Call     *waCall `json:"call,omitempty"`
	// The owner's own message in a one-to-one chat, as far as the phone knew it got: delivered or read.
	Delivery *string `json:"delivery,omitempty"`
}

type waHistory struct {
	Stars     []waStar     `json:"stars,omitempty"`
	Deletions []waDeletion `json:"deletions,omitempty"`
	Kind      string       `json:"kind"`
	// The phone's own sync progress, 0 to 100, as it sent it with this push.
	Progress  uint32       `json:"progress,omitempty"`
	Chats     []waChat     `json:"chats"`
	Contacts  []waContact  `json:"contacts"`
	Messages  []waMessage  `json:"messages"`
	Votes     []waVote     `json:"votes"`
	Reactions []waReaction `json:"reactions,omitempty"`
	// Chats emitted before in phone form whose person now has a LID; the CLI applies them first.
	Rekeys []waRekey `json:"rekeys,omitempty"`
	// Joins, leaves, admin changes and new titles, from the groups' service messages.
	Events []waChatEvent `json:"events,omitempty"`
	// The kept push this is, for historySaved; empty for one the device store does not keep.
	Push string `json:"push,omitempty"`

	oldest  map[string]rawKey // per chat, the oldest message the phone sent, kept or skipped
	sent    map[string]int    // per chat, how many messages the phone sent, kept or skipped
	learned known             // the push's own phone-to-LID mappings
}

type waAccount struct {
	JID  string  `json:"jid"`
	Name *string `json:"name"`
}

type waChatCard struct {
	Chat    waChat      `json:"chat"`
	Members []waContact `json:"members"`
}

// wire writes one JSON value per line to stdout. Every line goes through it, so lines never interleave.
type wire struct {
	mu  sync.Mutex
	enc *json.Encoder
}

func newWire(out io.Writer) *wire { return &wire{enc: json.NewEncoder(out)} }

func (w *wire) send(value any) {
	w.mu.Lock()
	defer w.mu.Unlock()
	_ = w.enc.Encode(value)
}

func (w *wire) hello(h hello)            { w.send(map[string]any{"hello": h}) }
func (w *wire) refuse(f error)           { w.send(map[string]any{"refused": f}) }
func (w *wire) ok(id int, value any)     { w.send(map[string]any{"id": id, "ok": value}) }
func (w *wire) fail(id int, f *refusal)  { w.send(map[string]any{"id": id, "error": f}) }
func (w *wire) event(name string, f any) { w.send(eventLine(name, f)) }
func (w *wire) connection(state, until string) {
	line := map[string]any{"event": "connection", "state": state}
	if until != "" {
		line["until"] = until
	}
	w.send(line)
}

// loginCode sends a code to show; `expires` is left out when WhatsApp gives the code no lifetime (a pairing code).
func (w *wire) loginCode(kind, code string, expires time.Time) {
	line := map[string]any{"login": kind, "code": code}
	if !expires.IsZero() {
		line["expires"] = iso(expires)
	}
	w.send(line)
}

func eventLine(name string, f any) map[string]any {
	return map[string]any{"event": name, fieldOf(name): f}
}
func deletedLine(chat, id string) map[string]any {
	return map[string]any{"event": "delete", "chat": chat, "id": id}
}
func starredLine(chat, id string, starred bool) map[string]any {
	return map[string]any{"event": "star", "chat": chat, "id": id, "starred": starred}
}

func fieldOf(event string) string {
	switch event {
	case "history", "vote", "reaction", "receipt":
		return event
	case "chat_event":
		return "change"
	}
	return "message"
}

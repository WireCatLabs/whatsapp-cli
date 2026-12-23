package main

import (
	"time"

	"go.mau.fi/whatsmeow/appstate"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
)

func (e *engine) endedBy() *refusal {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.ended
}

// end tells the CLI the connection's state, and keeps why WhatsApp ended it for the requests that follow.
func (e *engine) end(state string, why *refusal) {
	e.mu.Lock()
	e.ended = why
	e.mu.Unlock()
	until := ""
	if why != nil {
		until = why.Until
	}
	e.out.connection(state, until)
}

// handleReporting is handle with whatsmeow's success report: an announced history push or a live event that could not
// be kept is left unacknowledged (SynchronousAck), so WhatsApp delivers it again.
func (e *engine) handleReporting(raw any) bool {
	if evt, ok := raw.(*events.Message); ok {
		if n := evt.Message.GetProtocolMessage().GetHistorySyncNotification(); n != nil {
			if evt.Info.IsFromMe && e.downloads != nil {
				return e.historyPush(evt.Info.ID, n)
			}
			return true
		}
	}
	return e.handle(raw)
}

// handle answers false when a live event could not be kept.
func (e *engine) handle(raw any) bool {
	if e.snapshotChange(raw) {
		return true
	}
	kept := true
	switch evt := raw.(type) {
	case *events.Message:
		if evt.Message.GetProtocolMessage().GetHistorySyncNotification() != nil {
			return true // handleReporting keeps it
		} else if evt.Info.Chat.Server == types.NewsletterServer {
			if post, ok := e.conv.channelPost(evt); ok {
				kept = e.emit(eventLine("message", post))
			}
		} else if evt.Message.GetPollUpdateMessage() != nil {
			kept = e.pollVote(evt)
		} else if evt.Message.GetReactionMessage() != nil {
			kept = e.liveReaction(evt)
		} else if changed, ok := e.liveMessage(evt); ok {
			if changed.kind == "delete" {
				kept = e.emit(deletedLine(changed.message.Chat, changed.message.ID))
			} else {
				kept = e.emit(eventLine(changed.kind, changed.message))
			}
		}
	case *events.HistorySync:
		e.history("", evt)
	case keptHistory:
		e.history(evt.id, evt.HistorySync)
	case *events.Receipt:
		if evt.IsFromMe && evt.Sender.Device == 0 {
			phoneSeen(phoneSeenStamp, evt.Timestamp)
		}
		for _, receipt := range e.conv.receipts(evt) {
			kept = e.emit(eventLine("receipt", receipt)) && kept
		}
	case *events.Star:
		if chat, ok := e.appStateChat(evt.ChatJID, evt.MessageID); ok && evt.Action != nil {
			kept = e.emit(starredLine(chat, evt.MessageID, evt.Action.GetStarred()))
		}
	case *events.Archive, *events.Mute, *events.MarkChatAsRead:
		e.chatStateChanged(evt)
	case *events.GroupInfo:
		for _, change := range e.conv.groupChanges(evt) {
			kept = e.emit(eventLine("chat_event", change)) && kept
		}
		if notice, ok := e.conv.groupNotice(evt); ok {
			e.pushChats([]waChat{notice})
		}
	case *events.JoinedGroup:
		if chat, ok := e.conv.joined(evt); ok {
			e.pushChats([]waChat{chat})
		}
	case *events.DeleteForMe:
		if chat, ok := e.appStateChat(evt.ChatJID, evt.MessageID); ok {
			kept = e.emit(deletedLine(chat, evt.MessageID))
		}
	case *events.CallOffer, *events.CallOfferNotice, *events.CallAccept, *events.CallReject, *events.CallTerminate:
		kept = e.call(raw)
	case *events.OfflineSyncCompleted:
		kept = e.offlineReplayed()
	case *events.MediaRetry:
		phoneSeen(phoneSeenStamp, evt.Timestamp)
		e.retries.deliver(evt)
	case *events.LabelEdit, *events.LabelAssociationChat, *events.LabelAssociationMessage:
		if err := e.labels.update(e.ctx, evt); err != nil {
			e.labels.failed()
		}
	case *events.AppStateSyncError:
		e.recovery.failed(e.ctx, evt, time.Now())
		if evt.Name == appstate.WAPatchRegularHigh {
			e.mu.Lock()
			e.snapshot = waHistory{}
			e.mu.Unlock()
		}
		if evt.Name == appstate.WAPatchRegular {
			e.labels.failed()
		}
	case *events.AppStateSyncComplete:
		if evt.Name == appstate.WAPatchRegularHigh {
			e.flushSnapshot()
		}
		if evt.Name == appstate.WAPatchRegular {
			if err := e.labels.complete(e.ctx); err != nil {
				e.labels.failed()
			}
		}
		// The address book arrives in this patch; until then contacts have no names.
		if evt.Name == appstate.WAPatchCriticalUnblockLow {
			e.out.event("history", waHistory{Kind: "other", Chats: []waChat{}, Contacts: e.contacts(), Messages: []waMessage{}, Votes: []waVote{}})
		}
	case *events.Connected:
		e.refreshSelf()
		e.end("connected", nil)
		// While listening nothing else asks for the directory, so these pushes are how the store learns the joined
		// groups and the channels.
		go e.joinedGroups()
		go e.followedChannels()
		go e.replayHistoryPushes()
	case *events.Disconnected, *events.KeepAliveTimeout:
		e.out.connection("disconnected", "")
	case *events.KeepAliveRestored:
		e.out.connection("connected", "")
	case *events.LoggedOut:
		e.end("logged_out", loggedOut)
	case *events.StreamReplaced:
		e.end("replaced", replaced)
	case *events.NotifyAccountReachoutTimelock:
		e.reachout.noticed(e.ctx, evt)
	case *events.TemporaryBan:
		e.end("banned", bannedFor(evt.Expire, time.Now()))
	case *events.ClientOutdated:
		e.end("outdated", outdated)
	case *events.ConnectFailure:
		switch {
		case evt.Reason == events.ConnectFailureTempBanned:
			e.end("banned", banned)
		case evt.Reason == events.ConnectFailureClientOutdated:
			e.end("outdated", outdated)
		case evt.Reason.IsLoggedOut():
			e.end("logged_out", loggedOut)
		default:
			e.out.connection("disconnected", "")
		}
	}
	return kept
}

var (
	loggedOut = because("device.logged-out", "authentication_error", "WhatsApp logged this device out")
	replaced  = because("device.replaced", "provider_unavailable",
		"another connection took over this WhatsApp login; WhatsApp allows one per linked device")
	banned   = because("account.banned", "permission_error", "WhatsApp has banned or restricted this account; see the phone")
	outdated = because("client.outdated", "provider_unavailable", "WhatsApp no longer accepts this version of wa; update it")
)

// bannedFor dates the ban's end when WhatsApp gives one, so the CLI's hold on writes ends with it.
func bannedFor(expire time.Duration, now time.Time) *refusal {
	if expire <= 0 {
		return banned
	}
	dated := *banned
	dated.Until = iso(now.Add(expire))
	return &dated
}

// history hands a push on to the CLI. A kept push names its id, so the CLI can say once it is stored.
func (e *engine) history(push string, evt *events.HistorySync) {
	history := e.conv.history(evt.Data, e.client.ParseWebMessage)
	e.remember(history.Chats)
	rekeys := e.historyRekeys(history)
	if history.Kind == "on_demand" {
		history = e.onDemand(history, evt.Notification)
	}
	history.Rekeys = rekeys
	// An on-demand answer goes to the request that asked for it, which can ask again: it is done once handed on.
	if history.Kind == "on_demand" {
		if !history.empty() || len(rekeys) > 0 {
			e.out.event("history", history)
		}
		e.historySaved(push, true)
		return
	}
	history.Push = push
	e.out.event("history", history)
}

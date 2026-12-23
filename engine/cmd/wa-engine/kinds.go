package main

import (
	"regexp"
	"strings"

	"go.mau.fi/whatsmeow/proto/waE2E"
	"google.golang.org/protobuf/reflect/protoreflect"
)

// notMessages are the fields of waE2E.Message that never show as a message of their own, each with the reason. Any
// other field is a message: a kind missing here and from kindTexts is kept with its name for text, never dropped.
var notMessages = map[string]string{
	"senderKeyDistributionMessage":               "a group key, sent beside the real content",
	"fastRatchetKeySenderKeyDistributionMessage": "a group key",
	"groupRootKeyShare":                          "a group key",
	"rootSecretDistributeMessage":                "a key",
	"messageContextInfo":                         "facts about the message beside it",
	"statusLinkPreviewMetadata":                  "facts about a status's link",
	"deviceSentMessage":                          "whatsmeow opens it",
	"protocolMessage":                            "an edit or a deletion is read before this; the rest are settings and syncs",
	"limitSharingMessage":                        "a chat setting",
	"acp2SettingMessage":                         "a setting",
	"reactionMessage":                            "liveReaction and historyReactions read it",
	"encReactionMessage":                         "a reaction in a community; not decrypted",
	"pollUpdateMessage":                          "pollVote reads it",
	"pollAddOptionMessage":                       "a change to a poll",
	"splitPaymentUpdateMessage":                  "a change to a split payment",
	"scheduledCallEditMessage":                   "a change to a scheduled call",
	"secretEncryptedMessage":                     "an encrypted change to an earlier message; not decrypted",
	"encEventResponseMessage":                    "an answer to an event; not decrypted",
	"encCommentMessage":                          "converter.comment reads it; here it could not be decrypted",
	"keepInChatMessage":                          "keeps a disappearing message",
	"pinInChatMessage":                           "a pin",
	"albumMessage":                               "announces an album; each file is a message of its own",
	"eventCoverImage":                            "the picture of an event, sent beside it",
	"pollCreationOptionImageMessage":             "the picture of a poll answer, sent beside the poll",
	"stickerSyncRmrMessage":                      "a sticker sync between devices",
	"messageHistoryBundle":                       "older messages for a new group member, as a file",
	"call":                                       "a call's key; calls.go reports the call",
}

// kindTexts reads what WhatsApp shows as text, for the kinds textOf does not name.
var kindTexts = map[string]func(*waE2E.Message) string{
	"templateMessage":         func(m *waE2E.Message) string { return templateText(m.GetTemplateMessage()) },
	"highlyStructuredMessage": func(m *waE2E.Message) string { return structuredText(m.GetHighlyStructuredMessage()) },
	"interactiveMessage":      func(m *waE2E.Message) string { return interactiveText(m.GetInteractiveMessage()) },
	"interactiveResponseMessage": func(m *waE2E.Message) string {
		return m.GetInteractiveResponseMessage().GetBody().GetText()
	},
	"buttonsMessage": func(m *waE2E.Message) string {
		x := m.GetButtonsMessage()
		return textLines(x.GetText(), x.GetContentText(), x.GetFooterText())
	},
	"buttonsResponseMessage": func(m *waE2E.Message) string { return m.GetButtonsResponseMessage().GetSelectedDisplayText() },
	"templateButtonReplyMessage": func(m *waE2E.Message) string {
		return m.GetTemplateButtonReplyMessage().GetSelectedDisplayText()
	},
	"listMessage": func(m *waE2E.Message) string {
		x := m.GetListMessage()
		return textLines(x.GetTitle(), x.GetDescription(), x.GetFooterText())
	},
	"listResponseMessage": func(m *waE2E.Message) string {
		x := m.GetListResponseMessage()
		return textLines(x.GetTitle(), x.GetDescription())
	},
	"groupInviteMessage": func(m *waE2E.Message) string {
		x := m.GetGroupInviteMessage()
		return textLines(x.GetGroupName(), x.GetCaption())
	},
	"newsletterAdminInviteMessage": func(m *waE2E.Message) string {
		x := m.GetNewsletterAdminInviteMessage()
		return textLines(x.GetNewsletterName(), x.GetCaption())
	},
	"newsletterFollowerInviteMessageV2": func(m *waE2E.Message) string {
		x := m.GetNewsletterFollowerInviteMessageV2()
		return textLines(x.GetNewsletterName(), x.GetCaption())
	},
	"eventMessage": func(m *waE2E.Message) string {
		x := m.GetEventMessage()
		return textLines(x.GetName(), startOf(x.GetStartTime()), x.GetDescription(), x.GetJoinLink())
	},
	"eventInviteMessage": func(m *waE2E.Message) string {
		x := m.GetEventInviteMessage()
		return textLines(x.GetEventTitle(), startOf(x.GetStartTime()), x.GetCaption())
	},
	"productMessage": func(m *waE2E.Message) string {
		x := m.GetProductMessage()
		return textLines(x.GetProduct().GetTitle(), x.GetBody(), x.GetFooter())
	},
	"orderMessage": func(m *waE2E.Message) string {
		x := m.GetOrderMessage()
		return textLines(x.GetOrderTitle(), x.GetMessage())
	},
	"invoiceMessage":          func(m *waE2E.Message) string { return m.GetInvoiceMessage().GetNote() },
	"sendPaymentMessage":      func(m *waE2E.Message) string { return noteOf(m.GetSendPaymentMessage().GetNoteMessage()) },
	"requestPaymentMessage":   func(m *waE2E.Message) string { return noteOf(m.GetRequestPaymentMessage().GetNoteMessage()) },
	"commentMessage":          func(m *waE2E.Message) string { return noteOf(m.GetCommentMessage().GetMessage()) },
	"questionResponseMessage": func(m *waE2E.Message) string { return m.GetQuestionResponseMessage().GetText() },
	"stickerPackMessage": func(m *waE2E.Message) string {
		x := m.GetStickerPackMessage()
		return textLines(x.GetName(), x.GetCaption())
	},
	"pollResultSnapshotMessage":    func(m *waE2E.Message) string { return m.GetPollResultSnapshotMessage().GetName() },
	"pollResultSnapshotMessageV3":  func(m *waE2E.Message) string { return m.GetPollResultSnapshotMessageV3().GetName() },
	"scheduledCallCreationMessage": func(m *waE2E.Message) string { return m.GetScheduledCallCreationMessage().GetTitle() },
	"statusQuotedMessage":          func(m *waE2E.Message) string { return m.GetStatusQuotedMessage().GetText() },
	"statusQuestionAnswerMessage":  func(m *waE2E.Message) string { return m.GetStatusQuestionAnswerMessage().GetText() },
	"instantImageMessage":          func(m *waE2E.Message) string { return m.GetInstantImageMessage().GetCaption() },
	"placeholderMessage": func(*waE2E.Message) string {
		return "[a message this linked device cannot show; see the phone]"
	},
}

// otherText is a kind's visible text, or its name in brackets when it has none. It answers false for content that is
// no message: only fields of notMessages, or nothing at all.
func otherText(m *waE2E.Message) (string, bool) {
	kind := ""
	content := m.ProtoReflect()
	content.Range(func(field protoreflect.FieldDescriptor, _ protoreflect.Value) bool {
		if name := string(field.Name()); notMessages[name] == "" {
			kind = name
		}
		return kind == ""
	})
	if kind == "" {
		// A kind newer than this whatsmeow is a field it cannot name.
		return "[a message of a kind this version of wa does not know]", len(content.GetUnknown()) > 0
	}
	if read := kindTexts[kind]; read != nil {
		if text := read(m); text != "" {
			return text, true
		}
	}
	return "[" + kindName(kind) + "]", true
}

var (
	kindSuffix = regexp.MustCompile(`Mess+age(V\d+)?$`)
	kindWord   = regexp.MustCompile(`([a-z0-9])([A-Z])`)
)

func kindName(field string) string {
	return strings.ToLower(kindWord.ReplaceAllString(kindSuffix.ReplaceAllString(field, ""), "$1 $2"))
}

// opened takes a message out of the wrappers whatsmeow leaves closed, such as a spoiler or a group mention. A wrapper
// around a protocol message says only that something happened, so it stays and is kept by its name.
func opened(m *waE2E.Message) *waE2E.Message {
	for m != nil {
		var inner *waE2E.Message
		m.ProtoReflect().Range(func(field protoreflect.FieldDescriptor, value protoreflect.Value) bool {
			if field.Message() == nil || field.IsList() || notMessages[string(field.Name())] != "" {
				return true
			}
			if wrapper, ok := value.Message().Interface().(*waE2E.FutureProofMessage); ok {
				inner = wrapper.GetMessage()
			}
			return inner == nil
		})
		if inner == nil || inner.ProtocolMessage != nil {
			return m
		}
		m = inner
	}
	return m
}

func templateText(x *waE2E.TemplateMessage) string {
	if x.GetInteractiveMessageTemplate() != nil {
		return interactiveText(x.GetInteractiveMessageTemplate())
	}
	if row := x.GetFourRowTemplate(); row != nil {
		return textLines(structuredText(row.GetHighlyStructuredMessage()), structuredText(row.GetContent()), structuredText(row.GetFooter()))
	}
	row := x.GetHydratedFourRowTemplate()
	if row == nil {
		row = x.GetHydratedTemplate()
	}
	return textLines(row.GetHydratedTitleText(), row.GetHydratedContentText(), row.GetHydratedFooterText())
}

func structuredText(x *waE2E.HighlyStructuredMessage) string {
	if x.GetHydratedHsm() != nil {
		return templateText(x.GetHydratedHsm())
	}
	return textLines(x.GetParams()...)
}

func interactiveText(x *waE2E.InteractiveMessage) string {
	parts := []string{x.GetHeader().GetTitle(), x.GetHeader().GetSubtitle(), x.GetBody().GetText(), x.GetFooter().GetText()}
	for _, card := range x.GetCarouselMessage().GetCards() {
		parts = append(parts, interactiveText(card))
	}
	return textLines(parts...)
}

func noteOf(m *waE2E.Message) string {
	return textLines(m.GetConversation(), m.GetExtendedTextMessage().GetText())
}

func startOf(seconds int64) string {
	if seconds <= 0 {
		return ""
	}
	return iso(fromUnix(uint64(seconds)))
}

func textLines(parts ...string) string {
	shown := make([]string, 0, len(parts))
	for _, part := range parts {
		if part != "" {
			shown = append(shown, part)
		}
	}
	return strings.Join(shown, "\n")
}

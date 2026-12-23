package main

import (
	"testing"

	"go.mau.fi/whatsmeow/proto/waCommon"
	"go.mau.fi/whatsmeow/proto/waE2E"
	"google.golang.org/protobuf/encoding/protowire"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"
)

func TestAMessageOfAnyKindIsKeptWithItsTextOrItsName(t *testing.T) {
	body := proto.String("Your code is ready")
	unknown := &waE2E.Message{}
	unknown.ProtoReflect().SetUnknown(protowire.AppendVarint(protowire.AppendTag(nil, 19000, protowire.VarintType), 1))
	cases := []struct {
		name    string
		content *waE2E.Message
		want    string
	}{
		{"template", &waE2E.Message{TemplateMessage: &waE2E.TemplateMessage{
			HydratedTemplate: &waE2E.TemplateMessage_HydratedFourRowTemplate{HydratedContentText: body}}}, "Your code is ready"},
		{"buttons", &waE2E.Message{ButtonsMessage: &waE2E.ButtonsMessage{ContentText: body, FooterText: proto.String("Shop")}},
			"Your code is ready\nShop"},
		{"button pressed", &waE2E.Message{ButtonsResponseMessage: &waE2E.ButtonsResponseMessage{
			Response: &waE2E.ButtonsResponseMessage_SelectedDisplayText{SelectedDisplayText: "Yes"}}}, "Yes"},
		{"list", &waE2E.Message{ListMessage: &waE2E.ListMessage{Description: body}}, "Your code is ready"},
		{"interactive", &waE2E.Message{InteractiveMessage: &waE2E.InteractiveMessage{Body: &waE2E.InteractiveMessage_Body{Text: body}}},
			"Your code is ready"},
		{"interactive without text", &waE2E.Message{InteractiveMessage: &waE2E.InteractiveMessage{}}, "[interactive]"},
		{"group invite", &waE2E.Message{GroupInviteMessage: &waE2E.GroupInviteMessage{GroupName: proto.String("Book club")}}, "Book club"},
		{"event", &waE2E.Message{EventMessage: &waE2E.EventMessage{Name: proto.String("Dinner"), StartTime: proto.Int64(sentAt.Unix())}},
			"Dinner\n2026-09-01T10:00:00.000Z"},
		{"request for money", &waE2E.Message{RequestPaymentMessage: &waE2E.RequestPaymentMessage{}}, "[request payment]"},
		{"a spoiler's inside", &waE2E.Message{SpoilerMessage: &waE2E.FutureProofMessage{Message: text("the end")}}, "the end"},
		{"a mention in a status", &waE2E.Message{StatusMentionMessage: &waE2E.FutureProofMessage{
			Message: &waE2E.Message{ProtocolMessage: &waE2E.ProtocolMessage{}}}}, "[status mention]"},
		{"a kind newer than whatsmeow", unknown, "[a message of a kind this version of wa does not know]"},
		{"a group key beside the content", &waE2E.Message{
			SenderKeyDistributionMessage: &waE2E.SenderKeyDistributionMessage{},
			ListMessage:                  &waE2E.ListMessage{Title: body}}, "Your code is ready"},
	}
	for _, tc := range cases {
		changed, ok := testConverter().message(incoming(annLID, annLID, tc.content), nil)
		if !ok || changed.kind != "message" || changed.message.Text != tc.want {
			t.Errorf("%s: kept=%v text=%q, want %q", tc.name, ok, changed.message.Text, tc.want)
		}
	}
}

func TestAWrappedFileKeepsItsAttachment(t *testing.T) {
	photo := &waE2E.Message{SpoilerMessage: &waE2E.FutureProofMessage{Message: &waE2E.Message{ImageMessage: &waE2E.ImageMessage{}}}}
	changed, ok := testConverter().message(incoming(annLID, annLID, photo), nil)
	if !ok || len(changed.message.Attachments) != 1 || changed.message.Attachments[0].Kind != "photo" {
		t.Errorf("kept=%v attachments=%+v", ok, changed.message.Attachments)
	}
}

func TestAnEditToAnotherKindIsKept(t *testing.T) {
	edit := &waE2E.Message{ProtocolMessage: &waE2E.ProtocolMessage{
		Type: waE2E.ProtocolMessage_MESSAGE_EDIT.Enum(),
		Key:  &waCommon.MessageKey{ID: proto.String("A")},
		EditedMessage: &waE2E.Message{InteractiveMessage: &waE2E.InteractiveMessage{
			Body: &waE2E.InteractiveMessage_Body{Text: proto.String("sold out")}}},
	}}
	changed, ok := testConverter().message(incoming(annLID, annLID, edit), nil)
	if !ok || changed.kind != "edit" || changed.message.Text != "sold out" {
		t.Errorf("got %+v, %v", changed, ok)
	}
}

// inSwitch are the fields textOf names itself.
var inSwitch = map[string]bool{
	"conversation": true, "extendedTextMessage": true, "imageMessage": true, "videoMessage": true, "documentMessage": true,
	"audioMessage": true, "ptvMessage": true, "stickerMessage": true, "locationMessage": true, "liveLocationMessage": true,
	"contactMessage": true, "contactsArrayMessage": true, "pollCreationMessage": true, "pollCreationMessageV2": true,
	"pollCreationMessageV3": true, "pollCreationMessageV5": true, "pollCreationMessageV6": true,
}

// byName are the kinds kept with only their name: nobody has read what text they carry.
var byName = map[string]bool{
	"chat": true, "declinePaymentRequestMessage": true, "cancelPaymentRequestMessage": true, "paymentInviteMessage": true,
	"requestPhoneNumberMessage": true, "callLogMesssage": true, "bcallMessage": true,
	"richResponseMessage": true, "statusNotificationMessage": true, "messageHistoryNotice": true,
	"statusStickerInteractionMessage": true,
	"conditionalRevealMessage":        true, "paymentReminderMessage": true, "splitPaymentMessage": true, "musicMessage": true,
	"requestLocationMessage": true, "requestLocationUpdateMessage": true, "newsletterAdminProfileMessage": true,
}

func TestEveryKindOfMessageHasAnAnswer(t *testing.T) {
	fields := (&waE2E.Message{}).ProtoReflect().Descriptor().Fields()
	known := map[string]bool{}
	for i := range fields.Len() {
		field := fields.Get(i)
		name := string(field.Name())
		known[name] = true
		wrapper := field.Kind() == protoreflect.MessageKind && field.Message().Name() == "FutureProofMessage"
		if !inSwitch[name] && !byName[name] && !wrapper && kindTexts[name] == nil && notMessages[name] == "" {
			t.Errorf("waE2E.Message has a kind %q nobody decided on: read its text in kindTexts, add it to byName, or to notMessages with the reason", name)
		}
	}
	for name := range notMessages {
		if !known[name] {
			t.Errorf("notMessages names %q, which waE2E.Message does not have", name)
		}
	}
	for name := range kindTexts {
		if !known[name] {
			t.Errorf("kindTexts names %q, which waE2E.Message does not have", name)
		}
	}
}

func TestAChangeOrAKeyIsNoMessage(t *testing.T) {
	message := (&waE2E.Message{}).ProtoReflect()
	fields := message.Descriptor().Fields()
	for i := range fields.Len() {
		field := fields.Get(i)
		if notMessages[string(field.Name())] == "" {
			continue
		}
		content := &waE2E.Message{}
		content.ProtoReflect().Set(field, content.ProtoReflect().NewField(field))
		if changed, ok := testConverter().message(incoming(annLID, annLID, content), nil); ok {
			t.Errorf("%s came out as a message: %q", field.Name(), changed.message.Text)
		}
	}
}

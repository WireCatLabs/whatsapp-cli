package main

import (
	"strings"
	"testing"

	"go.mau.fi/whatsmeow"
)

// Each change of several requests, failed at its second: the answer says what the first one did, and keeps what an
// agent recovers by.
func TestAFailureAtALaterStepSaysWhatIsDone(t *testing.T) {
	changes := map[string]struct {
		fail func(error) error
		says string
	}{
		"album":   {func(err error) error { return partly("3EB0SYNTHETIC", err) }, "part of the album may have gone out"},
		"profile": {func(err error) error { return changedBefore([]string{"name"}, err) }, "the name is changed"},
		"privacy": {func(err error) error { return partlyChanged(err) }, "the privacy settings sent before this one did change"},
		"group": {func(err error) error {
			return takeSteps([]groupStep{{"name", func() error { return nil }}, {"description", func() error { return err }}})
		}, "the name is changed"},
	}
	for name, change := range changes {
		for cause, want := range map[error]struct{ code, reason string }{
			&whatsmeow.IQError{Code: 429}:  {"rate_limited", "account.rate-limited"},
			whatsmeow.ErrIQTimedOut:        {"outcome_unknown", ""},
			whatsmeow.ErrNotConnected:      {"outcome_unknown", ""},
			&whatsmeow.DisconnectedError{}: {"outcome_unknown", ""},
		} {
			got := (&engine{}).refusalFor("send", change.fail(cause))
			if got.Code != want.code || got.Reason != want.reason || !strings.Contains(got.Message, change.says) {
				t.Errorf("%s after %v: got %+v", name, cause, got)
			}
		}
	}
}

func TestAGroupsFirstRefusalNamesNoChangeAndStopsTheRest(t *testing.T) {
	refused := &whatsmeow.IQError{Code: 403}
	later := false
	err := takeSteps([]groupStep{
		{"name", func() error { return refused }},
		{"description", func() error { later = true; return nil }},
	})
	if got := classify(err); got.Code != "permission_error" || strings.Contains(got.Message, "changed") || later {
		t.Errorf("got %+v, went on: %v", got, later)
	}
	if err := takeSteps([]groupStep{{"name", func() error { return nil }}}); err != nil {
		t.Error(err)
	}
	if after("x", whatsmeow.ErrIQTimedOut); strings.HasPrefix(cutWrite.Message, "x") {
		t.Error("the shared refusal was changed")
	}
}

func TestAChangedGroupIsAnsweredWithWhatWasChanged(t *testing.T) {
	group := testConverter().group(groupInfo(), nil)
	title, topic, off, day := "Synthetic club", "", false, uint32(86400)
	var req request
	req.Title, req.Description, req.AddMode, req.Ephemeral = &title, &topic, "all_member_add", &day
	req.Approval, req.Announce = &off, &off
	group.apply(req)
	if *group.Chat.Name != title || group.Description != nil || group.AddMode != "all_member_add" || group.Approval ||
		group.Announce || group.Ephemeral != day || len(group.Members) != 3 {
		t.Errorf("got %+v", group)
	}
}

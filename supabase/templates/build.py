#!/usr/bin/env python3
"""C827 — Shadow's sign-in emails (Supabase Auth templates), built from one layout so every email looks the same.

Run:  python3 supabase/templates/build.py
Writes one .html per email next to this file, plus subjects.json. Paste each into the Supabase dashboard
(Authentication -> Emails -> Templates); see README.md. The {{ .X }} placeholders are Supabase's — leave them as is.

Rules for the copy (CLAUDE.md "Cardinal Principle"): plain words, say what the button does, say what happens if
the person didn't ask for this, never claim anything the system does not do.
"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = "https://www.shadowcfo.org"
LOGO = SITE + "/icon-192.png"   # PNG on purpose: most email apps block SVG images

INK, MUTED, LINE, PAGE, CARD, MIDNIGHT = "#10151b", "#5b6573", "#e6e8ec", "#f3f4f6", "#ffffff", "#0f1419"
FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"


def layout(preheader, heading, intro_html, button_label, button_url, after_html, fallback_url=True):
    button = ""
    if button_label:
        button = f"""
              <tr><td style="padding:8px 0 4px;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
                  <td style="border-radius:10px;background:{MIDNIGHT};">
                    <a href="{button_url}" target="_blank" style="display:inline-block;padding:14px 26px;font-family:{FONT};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">{button_label}</a>
                  </td>
                </tr></table>
              </td></tr>"""
    fallback = ""
    if button_label and fallback_url:
        fallback = f"""
              <tr><td style="padding:18px 0 0;font-family:{FONT};font-size:12px;line-height:1.6;color:{MUTED};">
                Button not working? Copy and paste this link into your browser:<br>
                <a href="{button_url}" target="_blank" style="color:{MUTED};word-break:break-all;">{button_url}</a>
              </td></tr>"""
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>{heading}</title>
</head>
<body style="margin:0;padding:0;background:{PAGE};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:{PAGE};">{preheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{PAGE};">
    <tr><td align="center" style="padding:32px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
        <tr><td style="background:{MIDNIGHT};border-radius:14px 14px 0 0;padding:22px 28px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td style="vertical-align:middle;"><img src="{LOGO}" width="36" height="36" alt="Shadow" style="display:block;border:0;border-radius:8px;"></td>
            <td style="vertical-align:middle;padding-left:12px;font-family:{FONT};font-size:15px;font-weight:700;letter-spacing:2px;color:#ffffff;">SHADOW CFO</td>
          </tr></table>
        </td></tr>
        <tr><td style="background:{CARD};border:1px solid {LINE};border-top:0;border-radius:0 0 14px 14px;padding:32px 28px 28px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr><td style="font-family:{FONT};font-size:22px;font-weight:700;line-height:1.3;color:{INK};padding-bottom:12px;">{heading}</td></tr>
            <tr><td style="font-family:{FONT};font-size:15px;line-height:1.6;color:{INK};padding-bottom:20px;">{intro_html}</td></tr>{button}
            <tr><td style="font-family:{FONT};font-size:14px;line-height:1.6;color:{MUTED};padding-top:20px;">{after_html}</td></tr>{fallback}
          </table>
        </td></tr>
        <tr><td style="padding:20px 8px 0;font-family:{FONT};font-size:12px;line-height:1.6;color:{MUTED};text-align:center;">
          Shadow will never ask for your password or your bank login by email.<br>
          You're getting this because this address was used on <a href="{SITE}" target="_blank" style="color:{MUTED};">shadowcfo.org</a>
          &nbsp;·&nbsp; <a href="{SITE}/privacy/" target="_blank" style="color:{MUTED};">Privacy</a>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
"""


def code_block(token):
    return (f'<div style="font-family:\'SFMono-Regular\',Menlo,Consolas,monospace;font-size:28px;font-weight:700;'
            f'letter-spacing:6px;color:{INK};background:{PAGE};border:1px solid {LINE};border-radius:10px;'
            f'padding:14px 18px;display:inline-block;">{token}</div>')


# Supabase's template names (dashboard tab → the key used by the Management API) — README.md lists both.
EMAILS = {
    "confirmation": dict(
        subject="Confirm your email for Shadow",
        html=layout(
            preheader="One tap to confirm your email and open your books.",
            heading="Confirm your email",
            intro_html="Thanks for signing up for Shadow. Tap the button below to confirm <strong>{{ .Email }}</strong> and open your books.",
            button_label="Confirm my email",
            button_url="{{ .ConfirmationURL }}",
            after_html="This link works once. If you didn't sign up for Shadow, you can ignore this email — nothing happens unless the link is used.",
        )),
    "recovery": dict(
        subject="Reset your Shadow password",
        html=layout(
            preheader="Choose a new password for your Shadow account.",
            heading="Reset your password",
            intro_html="We got a request to reset the password for <strong>{{ .Email }}</strong>. Tap the button to choose a new one.",
            button_label="Choose a new password",
            button_url="{{ .ConfirmationURL }}",
            after_html="For your security this link works once and expires after a short time. If you didn't ask to reset your password, ignore this email — your password won't change.",
        )),
    "email_change": dict(
        subject="Confirm your new email for Shadow",
        html=layout(
            preheader="Confirm the new email address on your Shadow account.",
            heading="Confirm your new email",
            intro_html="You asked to change your Shadow sign-in email from <strong>{{ .Email }}</strong> to <strong>{{ .NewEmail }}</strong>. Tap the button to confirm.",
            button_label="Confirm new email",
            button_url="{{ .ConfirmationURL }}",
            after_html="If you didn't ask for this, ignore this email — your sign-in email stays the same.",
        )),
    "magic_link": dict(
        subject="Your Shadow sign-in link",
        html=layout(
            preheader="Your one-time link to sign in to Shadow.",
            heading="Sign in to Shadow",
            intro_html="Tap the button to sign in as <strong>{{ .Email }}</strong>.",
            button_label="Sign in",
            button_url="{{ .ConfirmationURL }}",
            after_html="This link works once and expires after a short time. If you didn't try to sign in, ignore this email.",
        )),
    "invite": dict(
        subject="You've been invited to Shadow",
        html=layout(
            preheader="Accept your invitation to Shadow.",
            heading="You've been invited to Shadow",
            intro_html="You've been invited to join Shadow with <strong>{{ .Email }}</strong>. Tap the button to accept and set up your sign-in.",
            button_label="Accept invitation",
            button_url="{{ .ConfirmationURL }}",
            after_html="If you weren't expecting this, you can ignore this email.",
        )),
    "reauthentication": dict(
        subject="Your Shadow confirmation code",
        html=layout(
            preheader="Your Shadow confirmation code.",
            heading="Confirm it's you",
            intro_html="Enter this code in Shadow to continue:<br><br>" + code_block("{{ .Token }}"),
            button_label=None, button_url=None,
            after_html="The code expires after a short time. If you didn't ask for it, ignore this email and consider changing your password.",
        )),
}

if __name__ == "__main__":
    for key, e in EMAILS.items():
        with open(os.path.join(HERE, f"{key}.html"), "w") as f:
            f.write(e["html"])
    with open(os.path.join(HERE, "subjects.json"), "w") as f:
        json.dump({k: e["subject"] for k, e in EMAILS.items()}, f, indent=2)
        f.write("\n")
    print("wrote", ", ".join(f"{k}.html" for k in EMAILS), "+ subjects.json")

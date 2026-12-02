# Shadow's sign-in emails (C827)

These are the emails Supabase Auth sends to customers: confirm sign-up, password reset, email change, sign-in link,
invitation and the confirmation code. All six share one layout, built by `build.py`. **Change the copy in
`build.py` and run it.** Never hand-edit the `.html` files: a test checks they match what `build.py` writes.

```bash
python3 supabase/templates/build.py
```

## Putting them live (a production change, so it needs the operator's go-ahead)

Go to Supabase dashboard → **Authentication → Emails → Templates**. For each tab, paste the subject and the whole
`.html` file into the body, then **Save**:

| Dashboard tab | File | Subject |
|---|---|---|
| Confirm sign up | `confirmation.html` | Confirm your email for Shadow |
| Reset password | `recovery.html` | Reset your Shadow password |
| Change email address | `email_change.html` | Confirm your new email for Shadow |
| Magic link | `magic_link.html` | Your Shadow sign-in link |
| Invite user | `invite.html` | You've been invited to Shadow |
| Reauthentication | `reauthentication.html` | Your Shadow confirmation code |

Leave the `{{ .ConfirmationURL }}`, `{{ .Email }}`, `{{ .NewEmail }}` and `{{ .Token }}` placeholders exactly as
they are. Supabase fills them in when it sends the email.

**Check it:** on the live site, use "Forgot password" with an address you own. The email should show the Shadow
header and the button should open www.shadowcfo.org.

## The sender address: why this matters as much as the design

Until custom SMTP is set up, Supabase sends these emails **from its own address**, and only a few per hour for the
whole project. That is the biggest reason they look unofficial and land in spam, whatever the design.

1. Create an account with an email provider and add the domain `shadowcfo.org`. **Postmark** is the suggestion: it sends
   only transactional mail (no marketing lists sharing its servers) and the setup is two DNS records. (Resend was set
   aside by the operator on 2026-11-21.) Postmark's SMTP: host `smtp.postmarkapp.com`, port `587`, and the Server API
   token as BOTH username and password. New Postmark accounts must request approval before mailing outside the
   domain.
2. The provider gives you DNS records (SPF, DKIM and usually a return-path record). Add them in **Vercel → Domains →
   shadowcfo.org → DNS records**, because the domain was bought on Vercel. Also add a DMARC record
   (`_dmarc` TXT `v=DMARC1; p=none; rua=mailto:<your address>`) and tighten it to `p=quarantine` once mail is
   flowing cleanly.
3. In Supabase → **Authentication → Emails → SMTP Settings**, turn on custom SMTP and enter the provider's host, port,
   username and password. **Enter the password yourself.** It never goes in chat or in this repo.
   Sender: `Shadow <no-reply@shadowcfo.org>` (or `hello@`, if you'll read replies).
4. Raise the email rate limit under **Authentication → Rate Limits**, since the default is set for Supabase's
   shared sender.

## Other emails customers get

- **Stripe** (receipts, failed-payment and trial notices): branded in Stripe → Settings → Branding (logo, colour)
  and Settings → Customer emails. Nothing for this repo to do.
- **Team invitations** from the Team screen are a link the inviter copies and sends themselves. Shadow sends no
  email for them. The "Invite user" template above is only used if someone is invited from the Supabase dashboard.

# Email alerts (Cloudflare)

## Unlocks

Payment, refund, failed-renewal and weekly-report alerts by email. Step `email`.

## Cost

Free with Cloudflare Email Routing, which delivers only to addresses the human verified. Delivery to any address needs Email
Sending on the sender's domain, part of Workers Paid (the plan FounderData Pro mail needs anyway).

## Needs

Source: `docs/GUIDE.md`, "Alerts and weekly report".

- A domain in the same Cloudflare account as the Worker, with Email Routing on (or Email Sending, with FounderData Pro mail).
- The Worker's `send_email` binding named `EMAIL`.
- A sender on that domain, like `FounderData <alerts@acme.example>`, in `ALERT_EMAIL_FROM`.

## Fastest path  [agent, you]

1. **STOP**: the human turns on Email Routing for the domain (Cloudflare, the domain, Email, Email Routing) and confirms the
   destination address from the link Cloudflare emails. With FounderData Pro mail set up, the domain already sends.
2. [agent] `npm run setup -- --mail` writes the `EMAIL` binding into `wrangler.local.jsonc` (gitignored, the deployment's
   own config) and deploys. Without Pro, add `"send_email": [{ "name": "EMAIL" }]` there by hand and run `npm run setup`.
3. [agent] `npm run connect -- email` stores the sender (`ALERT_EMAIL_FROM`). It is not secret.
4. The human opens the dashboard, **Notifications**, adds an **Email** channel with their address and presses **Send**,
   then picks the test message. You cannot do this step without typing the admin password into a browser, so you do not.

## Connect command

```bash
npm run connect -- email
```

## Verify

`get_setup` `email`: `done` after the binding, the sender and an email channel exist. `GET /api/alerts` returns
`email: true` and `email_via: "cloudflare"`. The human confirms the test message arrived.

## What wrong looks like

- Send test says the sender is refused: the sender's address is off the Email Routing or Email Sending domain.
- Cloudflare refuses an address: it is not verified as a destination, and the domain has no Email Sending.
- `email_via: null`: the binding or the sender is missing. Run the two commands again.

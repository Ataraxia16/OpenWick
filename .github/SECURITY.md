# Security

Please don't report security problems in public issues.

Report them privately here: **[github.com/openwickhq/OpenWick/security/advisories/new](https://github.com/openwickhq/OpenWick/security/advisories/new)**

Say what the problem is, how to reproduce it, and which version you use. You'll get an answer within a week. Once it's fixed, you'll be credited in the release notes if you want.

Good to know: OpenWick's server listens only on your own computer (127.0.0.1) unless you change that on purpose, and API keys you add stay in your data folder. It contacts only the services listed in `lib/hosts.js` (the webhooks you set up for alerts are the exception), and refuses any other host, including on redirects. Custom indicator files added from outside the app don't run until you turn them on in My scripts. Its pages carry a strict Content-Security-Policy, and the desktop app only installs updates downloaded from OpenWick's GitHub releases that match their published checksum.

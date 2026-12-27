# Enquiry Assistant

Enter any company website and get a working client chat for that company.

The assistant reads the site, learns the services and facts, then answers clients in English, Arabic or the language they write in. Each conversation becomes a CRM record, a document checklist and a reply draft that waits for a person to approve it.

![Enquiry Assistant](docs/screenshot.png)

## Try it

Open `index.html` in a browser. The demo runs without a server or key, on three fictional businesses: a law firm, a dental clinic and an estate agency.

## Use it with a real website

You need Python 3.10+ and an [Anthropic API key](https://console.anthropic.com/).

```bash
pip install -r requirements.txt
cp .env.example .env      # add your ANTHROPIC_API_KEY
python server.py          # open http://127.0.0.1:8000
```

## How it works

1. `site_reader.py` reads the home page and up to seven useful pages, such as services, contact and prices.
2. The AI model turns them into a profile: services, facts, and what the site doesn't say.
3. The server drops any fact that doesn't point to a page it really read.
4. The chat answers from that profile. If a fact is missing, it says the team will confirm it.
5. The team sees the record fill in as the client types.

The API key stays on the server. Only public web addresses can be read, so the tool can't be pointed at private systems.

## Limits

- Sites built only with JavaScript can't be read yet.
- Setups are kept in memory and clear when the server restarts.
- The CRM record is shown on screen; it isn't sent to a real CRM, email or WhatsApp.
- `server.py` runs on your own computer. Add login and rate limits before putting it online.

## Tests

```bash
pip install pytest
pytest
```

Built by Mostafa Radwan. All sample businesses, names and numbers are fictional.

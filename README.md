# Project Risk Radar

See how one supplier message can put a release at risk. Project Risk Radar reads a delivery update, recalculates the schedule, and shows the source sentence behind the forecast.

**[Open the browser demo](https://assafsela-ai.github.io/project-risk-radar/)**

The demo uses a fictional project and runs in your browser. It needs no account, API key, or backend.

## Try it

1. Start with Project Orbit on track to launch on Thursday, March 12, 2026.
2. Select **Analyze supplier message**. The supplier now expects to deliver migration data on March 12.
3. The forecast moves to Monday, March 16. Acceptance testing starts Friday and needs two workdays. The timeline keeps the original plan visible so you can compare it with the forecast.
4. Select **Try a shorter delay**, then analyze the message again. A March 10 delivery fits the schedule. You can also edit the message or choose **Reset demo**.

## How it works

- A small Naive Bayes text classifier runs in the browser. It learns from the [fictional English examples](docs/data/training.js) and identifies sentences likely to contain a supplier delivery update.
- A date parser extracts one explicit date and keeps the source sentence. The demo accepts `March 12` and `2026-03-12` formats, within the March 9–31 scenario window. The model is intended for short English messages about migration data. For unclear messages, the demo asks for review and shows the original plan.
- The [schedule engine](docs/engine.js) applies task dependencies and a Monday-to-Friday calendar. The project records weekend deliveries on the next workday. Acceptance testing starts the workday after the recorded delivery, and launch can follow testing on the same day.

## Run locally

Use Node.js 22 or later. There are no packages to install.

```sh
npm start
npm test
```

Open [localhost on port 4173](http://127.0.0.1:4173) after starting the server. Run the tests from another terminal. The tests cover a missed launch, a delay within the buffer, a different delivery date, and messages that need review.

To reuse the demo, edit the [sample project and messages](docs/data/scenario.js). The static site lives in `docs/` and can be hosted on GitHub Pages or any static web host.

## License

[MIT](LICENSE)

# Project Risk Radar

See how one supplier message can put a release at risk. Project Risk Radar reads a delivery update, recalculates the schedule, and shows the source sentence behind the forecast.

**[Open the browser demo](https://assafsela-ai.github.io/project-risk-radar/)**

The demo uses a fictional project and runs in your browser. It needs no account, API key, or backend.

## Try it

1. Start with Project Orbit on track to launch on Thursday, March 12, 2026.
2. Select **Analyze supplier message**. The supplier now expects to deliver migration data on March 12.
3. The forecast moves to Monday, March 16. Acceptance testing starts Friday and needs two workdays. The timeline keeps the original plan visible so you can compare it with the forecast.
4. Select **Try a shorter delay**, then analyze the message again. A March 10 delivery fits the schedule. You can also edit the message or choose **Reset demo**.

## Use your own project

1. Open **Use your own project** and download the [CSV template](docs/data/project-template.csv). Edit the rows in a spreadsheet and save as UTF-8 CSV.
2. Choose the file and select **Load project**. The timeline shows your planned dates.
3. Paste a supplier update in English or Hebrew. For the clearest result, give one firm date in `YYYY-MM-DD` format. Try “The hardware will arrive on 2027-04-22” with the template.
4. Select **Analyze supplier message** to compare the new forecast with the plan and see which tasks moved.

Your file and message are read in the tab. The app does not send or store either. Refreshing the page returns to the demo.

| Column | Meaning |
| --- | --- |
| `id` | Unique task ID using letters A–Z, digits, underscores, or hyphens |
| `name` | Task name, in any language |
| `earliest` | Earliest planned date, as `YYYY-MM-DD` |
| `duration` | Whole workdays. Use `0` for milestones |
| `depends_on` | Parent task IDs separated by `|`. Use `delivery:1` to start one workday after delivery. Without a number, the task can start the day its predecessor finishes |
| `role` | Mark one zero-day milestone `supplier` and one `launch`. Leave other rows blank |
| `owner` | Optional team or person |

The importer accepts comma or semicolon separators and up to 200 tasks in a file of up to 256 KB. Link the supplier milestone to its downstream tasks so a supplier change can flow through to launch.

## Set your workdays

Open **Workdays** above the timeline. Pick **Mon–Fri**, **Sun–Thu**, or any set of weekdays, then select **Apply workdays**. The plan and any forecast you already ran update immediately. The selected days also apply when you load a CSV in the same tab.

Try the demo with “The migration data will now arrive on March 11.” The forecast is Friday, March 13 on Mon–Fri and Sunday, March 15 on Sun–Thu. Resetting the demo or refreshing the page restores Mon–Fri.

## How it works

- A small Naive Bayes text classifier runs in the browser. It learns from the [fictional English examples](docs/data/training.js) and identifies sentences likely to contain a supplier delivery update.
- The date parser accepts ISO dates and written English or Hebrew dates. Hebrew delivery phrases are matched with rules. A written date without a year uses the supplier milestone's planned year. The built-in scenario uses a March 9–31 window. For unclear messages, the app asks for review and shows the original plan.
- The [schedule engine](docs/engine.js) applies task dependencies and the selected workweek. It moves deliveries on days off to the next workday. In the demo, acceptance testing starts the workday after the scheduled delivery, and launch can follow testing on the same day.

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

# AirSpec AI

**An HVAC sales engineering demo by Vinit Vyas**

[Open the live demo](https://vinitvyas07.github.io/airspec-ai/)

![AirSpec AI · From a diffuser request to a reviewed quote](public/preview.png)

A sales rep needs 50 diffusers at 315 CFM each. The catalog lists two inlets at 314 CFM. Can either one meet a noise limit of NC 25?

AirSpec extracts the request into editable fields, checks every operating point in the selected family and shows the source for each decision. A simulated quote can move to review only when the selected point qualifies and the sample inventory covers the order.

## Try the sample

1. Open the prefilled **Office · SCD** request and extract its requirements.
2. Confirm the 1% tolerance, per-unit airflow and NC 25 limit. Leave neck size blank.
3. Choose **Confirm and match**. The permitted range is 311.85 to 318.15 CFM.
4. Open the evidence for the 8-inch inlet. Draft 50 units at the fictional price of CAD 48.75 each.
5. Switch to reviewer, check the details, record a reason and approve to download a simulated PDF.
6. Repeat with **Exact flow**. No point qualifies at zero tolerance.

| Inlet | Published airflow | Noise rating | Total pressure | Result at 1% |
| --- | ---: | ---: | ---: | --- |
| 6 in. | 314 CFM | NC 37 | 0.239 in. w.g. | Fails the sound limit by 12 points |
| 8 in. | 314 CFM | NC 22 | 0.082 in. w.g. | Passes the stated constraints |

## Engineering choices

- **Evidence before calculation.** Supported patterns extract quantities and units. When configured, a remote AI service can suggest literal phrases from the request. The application validates proposed phrases against the input and asks the user to confirm the fields.
- **Deterministic selection.** The TypeScript matcher checks every relevant row using scaled integer arithmetic for inclusive bounds. It distinguishes failed conditions from missing evidence. It never interpolates performance data.
- **Review and revision.** A repeated draft request with the same identifier reuses the prior result. Changed requirements supersede earlier active quotes. Approval requires a reason and expired pricing blocks export.
- **Guest privacy.** The record list, role switch, stock and approval decisions are simulated in this tab. Refreshing resets the session. Use fictional data. Choosing AI extraction sends the current text to the configured service and OpenAI.

## Scope and sources

This independent portfolio project uses a reviewed snapshot of 22 points across two families, each with a 24 × 24 in. face and 6 or 8 in. round neck. View the original performance tables on page 6 of the [SCD catalog](https://priceindustries.com/wp-content/uploads/Assets/literature/catalogs/catalog-pages/section%20c/scd-square-cone-diffuser-catalog.pdf#page=6) and the [SPD catalog](https://priceindustries.com/wp-content/uploads/Assets/literature/catalogs/catalog-pages/section%20c/spd-square-plaque-diffuser-catalog.pdf#page=6).

The private implementation uses FastAPI, PostgreSQL, pgvector and Ollama. This public React guest edition demonstrates the request, match and quote workflow without access to private logins, customer data or administrative uploads. It cannot place orders. Price Industries has no affiliation with this project. A qualified engineer must verify selections and source conditions.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm test
npm run dev
```

The local build works without an API key. Run `npm run build` and `npm run preview` to check the production output.

## Validation

The test suite includes 35 inputs with expected fields and matches generated from the Python v1 release, including all 22 seed points. Additional tests cover the quote lifecycle, session isolation, missing airflow basis, exact-flow rejection and PDF content. These checks establish regression coverage for the supplied examples. They do not estimate accuracy on new orders.

| Location | Responsibility |
| --- | --- |
| `src/main.tsx` | React workflow, evidence and forms |
| `src/sales.ts` | Extraction, matching, stock checks, revisions and review |
| `src/release.json` | Catalog snapshot, source URLs, patterns and sample inventory |
| `src/proposal.ts` | Browser-generated simulated quote |
| `tests/` | Regression cases and workflow tests |
| `.github/workflows/pages.yml` | Test and publish the static build |

## Deployment

Select GitHub Actions as the Pages source. Pushes to main run the tests, build the app and deploy the contents of `dist`. Pull requests run validation only.

To enable optional AI extraction, configure the public HTTPS origin of a compatible server in the repository variable `AIRSPEC_API_ORIGIN`. The server must allow the exact Pages origin, answer the CORS preflight and accept a JSON POST to `/api/v1/extract` with the `X-AirSpec` header set to `sales`. It returns a `phrases` object containing literal supporting spans. Keep any provider key and usage limits on that server. Never put a secret in a Vite variable, the repository or a static build.

# CreditSmart

[![Tests](https://github.com/Ansuman11055/CreditSmart/actions/workflows/tests.yml/badge.svg)](https://github.com/Ansuman11055/CreditSmart/actions/workflows/tests.yml)

A machine learning project that predicts which loans will default and explains every score. The loans it rates riskiest default 5 times as often as the ones it rates safest.

**[Try it live](https://creditsmart-ansuman.netlify.app)**. The free server sleeps between visits, so the first score can take a minute.

![Default rate across the 10,000 test loans, climbing from 4.6% for the safest 1,000 to 24.6% for the riskiest](docs/results.png)

## Results

Measured on 10,000 Lending Club loans the model never saw:

| Measure | Result |
|---|---|
| ROC-AUC (guessing: 0.5) | 0.633, 95% range 0.615 to 0.649 |
| PR-AUC (guessing: 0.128) | 0.196 |
| Defaults caught at the chosen threshold | 47%, with 19% precision |

I compared three models on a separate validation set:

| Model | ROC-AUC | 95% range |
|---|---|---|
| Logistic regression | 0.630 | 0.614 to 0.646 |
| Gradient boosting | 0.646 | 0.630 to 0.662 |
| Random forest (in use) | 0.639 | 0.623 to 0.654 |

The ranges overlap, so this data cannot say which is best. That points at the inputs, not the algorithm.

## How it works

1. **Prepare:** 50,000 loans are split into training, validation and test sets before anything is fitted, so test data cannot leak into training ([src/preprocess.py](src/preprocess.py)).
2. **Train:** balanced class weights handle the 12.8% default rate. The threshold is chosen on the validation set ([src/train.py](src/train.py)).
3. **Measure:** bootstrap ranges, default rate by risk group and a model comparison are saved to [models/evaluation.json](models/evaluation.json), which the website reads ([src/evaluate.py](src/evaluate.py)).
4. **Explain:** SHAP splits each score into the effect of all 12 inputs, and the effects add up to the score ([app/ml/ml_inference.py](app/ml/ml_inference.py)).
5. **Decide:** every endpoint approves below 0.40, sends 0.40 to 0.50 to a person and rejects from 0.50 up ([app/core/policy.py](app/core/policy.py)).

![One applicant's score with the effect of each input](docs/score.png)

## Limitations

- **The credit scores are made up.** Lending Club's public file had none, so they come from a formula over other columns plus noise ([data/README.md](data/README.md)).
- **Loans still being repaid count as "not defaulted"**, which hides some future defaults.
- **The score is a ranking, not a probability.** Training balances the classes, so 0.56 does not mean a 56% chance of default.
- **I set the approval cut-offs after seeing the test results**, so the default rates per decision are slightly optimistic.
- **It is an open demo.** There are no accounts, and anyone who can reach the API can use it.

## Run it

With Docker, the site and API run as one app at http://localhost:7860, using about 200 MB of memory:

```bash
docker build -t creditsmart .
docker run -p 7860:7860 creditsmart
```

For development you need Python 3.12 or newer and Node 20 or newer:

```bash
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --port 8000
```

In a second terminal:

```bash
npm install
npm run dev
```

Open http://localhost:3000. Interactive API docs are at http://localhost:8000/api/v1/docs.

## Put it online

The page runs on Netlify and the model on Render, both on free plans. The page opens at once. The model sleeps after 15 minutes without visitors, so the first score can take a minute.

1. **Render:** choose New, then Blueprint, and pick this repository. It reads `render.yaml`. For `CORS_ORIGINS`, enter the address the page will have, such as `https://your-site.netlify.app`.
2. **Netlify:** import this repository. It reads `netlify.toml`. Before the first deploy, add the environment variable `VITE_API_BASE_URL` with the Render address, such as `https://creditsmart-api.onrender.com`.
3. If Netlify gives the page a different address, change `CORS_ORIGINS` on Render to match.

The Render address also serves the whole site by itself. Each visitor can score 30 applicants a minute, so one person cannot use up the free server.

## API

| Endpoint | Returns |
|---|---|
| `POST /api/v1/predict` | Score, decision and every input's effect |
| `POST /api/v1/explain` | Top factors raising and lowering the risk |
| `POST /api/v1/decision` | Score, explanation and policy decision together |
| `POST /api/v1/advice` | The decision plus plain-language advice |
| `GET /api/v1/ready` | Whether the trained model is loaded |

If the model files cannot be loaded, the API falls back to a rule-based score and says so in `model_version`.

## Retrain and test

```bash
python -m src.train      # train, measure and save the model
python -m src.evaluate   # measure the saved model again
pytest tests
```

## Licence

[MIT](LICENSE)

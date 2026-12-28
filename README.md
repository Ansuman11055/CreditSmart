# CreditSmart

[![Tests](https://github.com/Ansuman11055/CreditSmart/actions/workflows/tests.yml/badge.svg)](https://github.com/Ansuman11055/CreditSmart/actions/workflows/tests.yml)

A machine learning project that predicts which loans will default and explains every score. The loans it rates riskiest default 7 times as often as the ones it rates safest.

**[Try it live](https://creditsmart-ansuman.vercel.app)**. The free server sleeps between visits, so the first score can take a minute.

![Default rate across the 10,000 test loans, climbing from 4.7% for the safest 1,000 to 31.9% for the riskiest](docs/results.png)

## Results

Measured on 10,000 Lending Club loans, all newer than the ones the model learned from:

| Measure | Result |
|---|---|
| ROC-AUC (guessing: 0.5) | 0.675, 95% range 0.662 to 0.689 |
| PR-AUC (guessing: 0.153) | 0.265 |
| Defaults caught at the chosen threshold | 55%, with 25% precision |

I compared three models on a separate validation set:

| Model | ROC-AUC | 95% range |
|---|---|---|
| Logistic regression | 0.662 | 0.649 to 0.678 |
| Gradient boosting | 0.666 | 0.652 to 0.681 |
| Random forest (in use) | 0.663 | 0.650 to 0.680 |

The ranges overlap, so this data cannot say which is best. That points at the inputs, not the algorithm.

## How it works

1. **Prepare:** 50,000 loans issued from 2010 to 2013 are split by date. The model learns from the oldest 30,000 and is tested on the newest 10,000, as a lender would have to ([src/preprocess.py](src/preprocess.py)).
2. **Train:** balanced class weights handle the 15.6% default rate. The threshold is chosen on the validation set ([src/train.py](src/train.py)).
3. **Measure:** bootstrap ranges, default rate by risk group and a model comparison are saved to [models/evaluation.json](models/evaluation.json), which the website reads ([src/evaluate.py](src/evaluate.py)).
4. **Explain:** SHAP splits each score into the effect of all 12 inputs, and the effects add up to the score ([app/ml/ml_inference.py](app/ml/ml_inference.py)).
5. **Decide:** every endpoint approves below 0.45, sends 0.45 to 0.55 to a person and rejects from 0.55 up ([app/core/policy.py](app/core/policy.py)).

![One applicant's score with the effect of each input](docs/score.png)

## Limitations

- **It only knows approved loans.** Lending Club turned most weak applicants away, so no loan here has a credit score below 660.
- **The loans are from 2010 to 2013.** Later years still had open loans when the file was made, and counting those would distort the default rate ([data/README.md](data/README.md)).
- **It leaves out Lending Club's own grade and interest rate.** They already contain Lending Club's risk decision, so using them would be a shortcut.
- **The score is a ranking, not a probability.** Training balances the classes, so 0.56 does not mean a 56% chance of default.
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

The page runs on Vercel and the model on Render, both on free plans. The page opens at once. The model sleeps after 15 minutes without visitors, so the first score can take a minute.

1. **Render:** choose New, then Blueprint, and pick this repository. It reads `render.yaml`. For `CORS_ORIGINS`, enter the address the page will have, such as `https://your-site.vercel.app`.
2. **Vercel:** import this repository. It reads `vercel.json`. Before the first deploy, add the environment variable `VITE_API_BASE_URL` with the Render address, such as `https://creditsmart-api.onrender.com`.
3. If Vercel gives the page a different address, change `CORS_ORIGINS` on Render to match.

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

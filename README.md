# CreditSmart

[![Tests](https://github.com/Ansuman11055/CreditSmart/actions/workflows/tests.yml/badge.svg)](https://github.com/Ansuman11055/CreditSmart/actions/workflows/tests.yml)

Scores how risky a loan applicant is and shows which inputs pushed the score up or down.

A Random Forest trained on 50,000 Lending Club loans, served by FastAPI, explained with SHAP, with a React dashboard. This is a portfolio project. Do not use it for real lending decisions.

## Results

Measured on 10,000 loans the model never saw. The decision threshold was chosen on a separate validation set.

| Metric | Test |
|---|---|
| ROC-AUC | 0.633 |
| PR-AUC | 0.196 (random guessing: 0.128) |
| Recall / precision at 0.52 | 0.47 / 0.19 |

The score is modest at separating good loans from bad ones, but it ranks them in the right order:

| Risk score | Test loans | Actually defaulted |
|---|---|---|
| up to 0.40 | 1,907 | 6% |
| 0.40 to 0.50 | 4,102 | 11% |
| 0.50 to 0.60 | 3,288 | 16% |
| above 0.60 | 703 | 26% |

Every endpoint applies the same policy ([app/core/policy.py](app/core/policy.py)): approve below 0.40, manual review from 0.40 to 0.50, reject from 0.50 up. On the test loans that approves 19% of applicants, of whom 6% defaulted, against 13% overall. I set these cut-offs after looking at the test table above, so treat those figures as slightly optimistic.

I compared logistic regression, Random Forest and gradient boosting on the validation set. All landed between 0.63 and 0.645 ROC-AUC, so the limit is the data, not the algorithm.

## Limitations

- **The credit score in the data is synthetic.** Lending Club's public file has none, so it is a formula over other columns plus noise ([data/README.md](data/README.md)).
- **Loans still being repaid count as "not defaulted"**, which hides some future defaults.
- **The risk score is relative, not a probability.** Training balances the classes, so 0.56 does not mean a 56% chance of default.
- **Sign-in is a demo.** Accounts live only in the browser, and the API has no authentication.

## Run it

Needs Python 3.12 or newer and Node 20 or newer.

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

Open http://localhost:3000. The interactive API docs are at http://localhost:8000/api/v1/docs.

## API

| Endpoint | Returns |
|---|---|
| `POST /api/v1/predict` | Risk score, risk level and every input's contribution |
| `POST /api/v1/explain` | Top factors raising and lowering the risk |
| `POST /api/v1/decision` | Score, explanation and policy decision together |
| `POST /api/v1/advice` | The decision plus plain-language advice |
| `GET /api/v1/health` | Whether the trained model is loaded |

If the model files cannot be loaded, the API falls back to a rule-based score and reports it in `model_version`.

## Retrain and test

```bash
python -m src.train
pytest tests
```

Training writes `model.joblib`, `preprocessor.joblib` and `shap_explainer.joblib` together. They must come from the same run and the scikit-learn version in `requirements.txt`.

## Layout

```
app/          FastAPI service: endpoints, model serving, SHAP, policy rules
src/*.py      Preprocessing and training
src/lib, src/hooks, components, pages    React dashboard
models/       Trained model, preprocessor and SHAP explainer
data/         Training data and how it was prepared
tests/        Backend tests
```

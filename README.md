# Replication of Ockenfels, Sliwka & Werner, "Multirater Performance Evaluations and Incentives"

Problem Sets 3 and 4, Empirical Methods (University of Zurich, HS 2026)
Group: Nanami Fähndrich, Anina Kastner, Nicolas Santner, Stephania Skortidis

This repository contains our own R code for the replication of Table 3 and Figure 1 of
Ockenfels, A., Sliwka, D., & Werner, P., *Journal of Labor Economics* 43(4), 985–1004,
https://doi.org/10.1086/730321, and for our extension (fixed vs. random effects with Hausman test).

## Quick start

Download and extract the repository. Set the working directory to the PS3 folder and run the master script:

```r
setwd("<path>/Empirical_Methods_HS26/PS3")
source("code/00_run_all.R")
```

This reproduces all tables and figures of the report from the raw data. No random numbers are used.

## Folder structure

| Folder / file | Content |
|---|---|
| `PS3/code/00_run_all.R` | Master script, runs scripts 04–07 in this order |
| `PS3/code/04_table3_submission.R` | Replication of Table 3 (report: Table 1) → `PS3/output/Table3_Replication.docx/.png` |
| `PS3/code/05_figure1_submission.R` | Replication of Figure 1 (report: Figure 1) → `PS3/output/Figure1_Replication.png` |
| `PS3/code/06_extension_fe_vs_re.R` | Extension: random vs. fixed effects with Hausman test (report: Table 2) → `PS3/output/Table_Extension_FE_vs_RE.docx/.png` |
| `PS3/code/07_critical_evaluation_checks.R` | Checks for Section 4.1 of the report (omitted variables, reverse causality, team ratings, learning, correlations); results are printed to the console |
| `PS3/data/Replication_Data_OSW_Multi-rater.dta` | Original replication data from the JOLE supplementary material (unmodified) |
| `PS3/output/` | Tables and figures as used in the report |

## Data source

The data file is taken unmodified from the authors' replication package (JOLE supplementary material):
https://www.journals.uchicago.edu/doi/10.1086/730321#supplementary-materials

The authors' original code (Stata do-file) and output are **not** part of this repository.

## Software

R 4.4.1 with the packages haven, plm, lmtest, car, flextable, ggplot2 and gridExtra.

```r
install.packages(c("haven", "plm", "lmtest", "car", "flextable", "ggplot2", "gridExtra"))
```

## Problem Set 4: interactive website

Website (GitHub Pages): https://nici0902.github.io/Empirical_Methods_HS26/

The website is plain HTML/CSS/JavaScript in the folder `docs/` (no build step). Formulas are rendered with KaTeX, loaded from the jsDelivr CDN.
All numbers on the website are computed from the same raw data by one R script:

```r
# run from the repository root (the folder that contains PS3/, PS4/ and docs/)
setwd("<path>/Empirical_Methods_HS26")
source("PS4/code/build_website_data.R")   # writes docs/data.js
```

| Folder / file | Content |
|---|---|
| `PS4/code/build_website_data.R` | Computes the regressions (random and fixed effects for all rounds, rounds 1–5 and rounds 6–10), the descriptive statistics and the data points for the charts → `docs/data.js` |
| `docs/index.html` | Website: summary, interactive charts and table, exam-style questions |
| `docs/app.js` | Interactive charts (plain JavaScript and SVG) |
| `docs/style.css` | Layout and styles |
| `docs/data.js` | Generated data for the website (do not edit by hand) |

Additional R package for PS4: jsonlite (`install.packages("jsonlite")`).
To view the website locally, open `docs/index.html` in a browser.

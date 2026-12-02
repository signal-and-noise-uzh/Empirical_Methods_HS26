# ------------------------------------------------------------------------------
# Problem Set 4: data for the interactive website (docs/).
# Computes everything the website shows from the raw replication data and
# writes it to docs/data.js (one JavaScript object, so the site also works
# when index.html is opened locally without a web server).
#
# Run from the repository root:   Rscript PS4/code/build_website_data.R
# Packages (install once): haven, plm, lmtest, car, jsonlite
# ------------------------------------------------------------------------------
library(haven); library(plm); library(lmtest); library(car); library(jsonlite)

# 1. Data (same construction as for Table 3 in PS3) -----------------------------
data <- read_dta("PS3/data/Replication_Data_OSW_Multi-rater.dta")
t3 <- subset(data, agent == 0)
t3$used_signal <- ifelse(t3$treatment == 1, t3$first_signal,
                         (t3$first_signal + t3$second_signal + t3$third_signal) / 3)
mean_first <- ave(t3$first_signal, t3$group_id, t3$period)
t3$used_signal[t3$treatment == 3] <- mean_first[t3$treatment == 3]
t3 <- subset(t3, !(treatment == 3 & employer > 1))
stopifnot(nrow(t3) == 730)
t3$used_signalXtr_1Su3Si <- t3$used_signal * t3$tr_1Su3Si
t3$used_signalXtr_3Su3Si <- t3$used_signal * t3$tr_3Su3Si

# 2. Regressions: Table 3 with random effects (paper) and fixed effects (our
#    extension), for all rounds, rounds 1-5 and rounds 6-10 ---------------------
f_single <- rating ~ used_signal
f_all_re <- rating ~ used_signal + tr_1Su3Si + used_signalXtr_1Su3Si + tr_3Su3Si + used_signalXtr_3Su3Si
f_all_fe <- rating ~ used_signal + used_signalXtr_1Su3Si + used_signalXtr_3Su3Si
fit <- function(f, d, model) plm(f, data = d, index = c("group_id", "period"), model = model)
vc  <- function(m) plm::vcovHC(m, type = "sss", cluster = "group")

coefs <- function(m) {
  ct <- coeftest(m, vcov. = vc(m))
  lapply(setNames(rownames(ct), rownames(ct)), function(v)
    list(b = unname(ct[v, 1]), se = unname(ct[v, 2]), p = 2 * pnorm(-abs(unname(ct[v, 3])))))
}
samples <- list(all = 1:10, early = 1:5, late = 6:10)
regs <- lapply(samples, function(rounds) {
  d <- subset(t3, period %in% rounds)
  specs <- list(c1 = list(d = subset(d, treatment == 1), re = f_single, fe = f_single),
                c2 = list(d = subset(d, treatment == 2), re = f_single, fe = f_single),
                c3 = list(d = subset(d, treatment == 3), re = f_single, fe = f_single),
                c4 = list(d = d, re = f_all_re, fe = f_all_fe))
  lapply(specs, function(s) {
    m_re <- fit(s$re, s$d, "random"); m_fe <- fit(s$fe, s$d, "within")
    h <- phtest(s$re, data = s$d, index = c("group_id", "period"), method = "aux",
                vcov = function(x) plm::vcovHC(x, type = "sss", cluster = "group"))
    out <- list(re = coefs(m_re), fe = coefs(m_fe), n = nrow(s$d),
                groups = length(unique(s$d$group_id)),
                hausman = list(stat = unname(h$statistic), p = h$p.value))
    if ("tr_1Su3Si" %in% all.vars(s$re)) {  # Wald test: equal interaction effects
      wald <- function(m) linearHypothesis(m, "used_signalXtr_1Su3Si = used_signalXtr_3Su3Si",
                                           vcov. = vc(m), test = "Chisq")$`Pr(>Chisq)`[2]
      out$wald_p <- list(re = wald(m_re), fe = wald(m_fe))
    }
    out
  })
})
# check against the report (Table 1 and Table 2)
stopifnot(abs(regs$all$c1$re$used_signal$b - 0.469) < 5e-4,
          abs(regs$all$c1$fe$used_signal$b - 0.455) < 5e-4,
          abs(regs$all$c4$wald_p$re - 0.457) < 5e-4)

# 3. Raw points for the scatter plot ---------------------------------------------
#    g = supervisor group, d = |rating - true performance| (variable "deviation")
points <- data.frame(t = t3$treatment, r = t3$period, g = t3$group_id, s = round(t3$used_signal, 3),
                     y = t3$rating, q = t3$performance, d = t3$deviation)

# 4. Descriptives (group-level means, so each supervisor group counts once) ---
#    (a) rating error |rating - true performance| by treatment and part
#    (b) employee performance by treatment and round
se <- function(x) sd(x) / sqrt(length(x))
t3$part <- ifelse(t3$period <= 5, 1, 2)
g_err <- aggregate(deviation ~ group_id + treatment + part, data = t3, mean)
err <- do.call(rbind, lapply(split(g_err, list(g_err$treatment, g_err$part)), function(d)
  data.frame(t = d$treatment[1], part = d$part[1], mean = mean(d$deviation), se = se(d$deviation), groups = nrow(d))))
agents <- subset(data, agent == 1)
perf <- do.call(rbind, lapply(split(agents, list(agents$treatment, agents$period)), function(d)
  data.frame(t = d$treatment[1], r = d$period[1], mean = mean(d$performance), se = se(d$performance), n = nrow(d))))

# employee output per group and round (one employee per group), for resampling on the website
agent_rows <- data.frame(t = agents$treatment, r = agents$period, g = agents$group_id, p = agents$performance)

# 5. Noise in a single signal (signal - true performance) and the Bayesian
#    benchmark used in Figure 1 (prior mean and variance as in the authors' do-file)
noise <- as.data.frame(table(t3_noise = data$first_signal[data$agent == 0] -
                               data$performance[data$agent == 0]))
noise <- data.frame(e = as.numeric(as.character(noise$t3_noise)), n = noise$Freq)
bayes <- list(mP = 8.112329, vP = 3.196103^2, vE = 9)

# 6. Write docs/data.js ------------------------------------------------------------
rownames(err) <- NULL; rownames(perf) <- NULL
err <- err[order(err$t, err$part), ]; perf <- perf[order(perf$t, perf$r), ]
rownames(err) <- NULL; rownames(perf) <- NULL
site <- list(regs = regs, points = points, agents = agent_rows, err = err,
             perf = perf, noise = noise, bayes = bayes,
             groups = as.list(tapply(t3$group_id, t3$treatment, function(g) length(unique(g)))))
dir.create("docs", showWarnings = FALSE)
writeLines(c("// Generated by PS4/code/build_website_data.R - do not edit by hand.",
             paste0("window.SITE_DATA = ", toJSON(site, auto_unbox = TRUE, digits = 6, dataframe = "rows"), ";")),
           "docs/data.js")
cat("docs/data.js written\n")

# Shared Operations

The scoring pages reuse a small set of operations. Each is defined once here, and every calculation that uses one states its own inputs, reference population, and weights. The weighted operations skip missing values and any weight that is zero, negative, or invalid. If nothing usable remains, they return missing rather than zero, except [effective count](#effective-count), which returns 0.

## Linear Scaling and Clamping

Linear scaling places a value on a ruler from a chosen minimum to a chosen maximum: the minimum becomes 0, the maximum becomes 1, and halfway becomes 0.5. Clamping then holds values that fall outside the ruler at its nearest end. For lower bound $L$, upper bound $U>L$, and input $x$:

$$
\operatorname{linearScale}_{L}^{U}(x)=\frac{x-L}{U-L},\qquad
\operatorname{clamp}_{L}^{U}(x)=\min\bigl(U,\max(L,x)\bigr).
$$

The subscript is the lower bound and the superscript the upper bound. Scaling alone can return values below 0 or above 1; after clamping to 0–1, multiplying by 100 gives a 0–100 score. Each calculation states whether its bounds are observed values or chosen endpoints and whether it clamps. Missing inputs stay missing. When the bounds are equal, every value scales to 1, so a benchmark on which all models tie gives each of them 100.

![Linear scaling with clamping to 0–1 or 0–100.](../assets/methodology/linear-mapping.svg)

## Weighted Mean

The weighted mean gives each value influence in proportion to its weight, so a benchmark or model counts as much as policy intends rather than as often as it appears in the data:

$$
\operatorname{weightedMean}_i(x_i;w_i)=\frac{\sum_i w_ix_i}{\sum_i w_i}.
$$

The subscript $i$ marks what the mean runs over, and the weight follows the semicolon; the operations below use the same convention. With equal weights, this is the ordinary mean.

![A weight acts like a count: a point with several times the weight pulls the mean as that many equal points would. The weighted mean of the upper row is the ordinary mean of the lower row.](../assets/methodology/weighted-mean.svg)

## Weighted Median and Quantiles

A weighted quantile at fraction $r$ is the value reached when the running total of weight first covers $r$ of the total weight. The weighted median is the quantile at $r=0.5$: half the weight lies at or below it. Medians resist extreme values, so they are used wherever one unusual model should not move a reference.

Equal values merge their weights. With the distinct values sorted as $x_1<\cdots<x_n$, the share $r_i$ of total weight held by the first $i$ values is:

$$
r_i=\frac{w_1+\cdots+w_i}{w_1+\cdots+w_n}.
$$

For $0<r<1$, the quantile is read at the first $i$ with $r_i\ge r$. If the running total lands exactly on $r$, the boundary falls between two values, and the quantile is their mean:

$$
\operatorname{weightedQuantile}(r)=
\begin{cases}
\dfrac{x_i+x_{i+1}}{2}, & r=r_i\text{ and }i<n,\\[6pt]
x_i, & \text{otherwise}.
\end{cases}
$$

![Each step rises by one value’s weight share. A line at r that crosses a rise returns that value; a line exactly on a step top runs along the flat and returns the mean of its two neighbors.](../assets/methodology/weighted-quantile-steps.svg)

At $r=0$ the quantile is the smallest value, and at $r=1$ the largest. The weighted median is $\operatorname{weightedMedian}_i(x_i;w_i)=\operatorname{weightedQuantile}(0.5)$. The ordinary median $\operatorname{median}_i(x_i)$ uses equal weights, so an even number of values gives the mean of the two middle values. Taking the mean at an exact boundary is the convention used here; other weighted-quantile definitions exist.

## Median Absolute Deviation

The median absolute deviation (MAD) says how far values typically lie from their center. One weighted median finds the center $\tilde x$, and a second finds the median distance from it. Because both steps are medians, extreme values barely move the result:

$$
\tilde x=\operatorname{weightedMedian}_i(x_i;w_i),\qquad \operatorname{scaledMAD}_i(x_i;w_i)=1.4826\operatorname{weightedMedian}_i\bigl(|x_i-\tilde x|;w_i\bigr).
$$

![Center first; then fold into distances and find their median.](../assets/methodology/weighted-mad.svg)

![The same fold on individual values: each moves to its distance from the median, and the weight laid end to end in order of distance passes 50% at the MAD.](../assets/methodology/weighted-mad-points.svg)

Values equally far below and above the center fold onto the same distance and keep their weights. Both figures are illustrative.

The factor 1.4826 puts the MAD on the scale of a standard deviation. In a normal distribution with standard deviation $\sigma$, half the values lie within $0.67449\sigma$ of the center, and $1/0.67449\approx1.4826$. The factor is a statistical convention: values that are not normally distributed can have a scaled MAD that differs from their standard deviation.

![Normal-distribution illustration: the middle 50% lies within one MAD of the center.](../assets/methodology/normal-mad.svg)

## Weighted Ranks

A weighted rank is the reverse of a quantile: it reports what share of the weight lies below a value $x$. The two rank operations differ only in how they count weight tied at $x$. The quantile rank counts half of it, placing tied values at the middle of their shared range:

$$
\operatorname{weightedQuantileRank}(x)=100\frac{\sum_{x_i<x}w_i+\tfrac12\sum_{x_i=x}w_i}{\sum_iw_i}.
$$

The percentile rank counts all of it:

$$
\operatorname{weightedPercentileRank}(x)=100\frac{\sum_{x_i\le x}w_i}{\sum_iw_i}.
$$

![Both ranks count all weight below x; the quantile rank adds half the weight tied at x, the percentile rank adds all of it.](../assets/methodology/weighted-ranks.svg)

Both return 0–100; a calculation that needs a 0–1 fraction divides by 100. The quantile rank is used wherever a standing in one distribution is read back as a value in another: for [index results](intelligence-agentic.md#index-results-on-the-benchmark-mean-scale), the [fitted order](intelligence-agentic.md#blending-the-fitted-order) of shared-benchmark comparisons, and [estimates from other benchmarks](imputation.md#benchmark-results-from-other-benchmarks). [Resource efficiency scores](speed-value.md#resource-efficiency-score) use the percentile rank, so the lowest resource use ranks at exactly 100.

## Effective Count

Effective count measures how broadly influence is shared. Equal weights across $n$ inputs give $n$; as one weight dominates, the count falls toward 1. It is used where support should come from several inputs rather than one dominant one:

$$
\operatorname{effectiveCount}_i(w_i)=\frac{(\sum_iw_i)^2}{\sum_iw_i^2}.
$$

Scaling every weight by the same factor leaves the count unchanged. Effective count describes the distribution of influence, not prediction accuracy or independence between inputs.

![As the largest input’s share grows, the maximum count falls from n toward 1. The curve shares the rest of the weight equally; with the same largest share, an uneven rest gives a lower count.](../assets/methodology/effective-count-curve.svg)

## Smoothstep

Smoothstep rises from 0 to 1 along an S-curve, easing in at the start and out at the end. It makes an adjustment change gradually near its thresholds, without the sharp corners of clamped linear scaling. Its input is clamped to 0–1, so the output stays at 0 below the interval and at 1 above it:

$$
\operatorname{smoothstep}(x)=u^2(3-2u),\qquad u=\operatorname{clamp}_{0}^{1}(x).
$$

![Smoothstep leaves 0 and reaches 1 with flat ends. Its rate of change starts and ends at zero, where clamped linear scaling jumps at both thresholds, and peaks midway at 1.5 times the linear rate.](../assets/methodology/smoothstep.svg)

It sets [score retention](intelligence-agentic.md#evidence-support-and-score-retention), [peer support](speed-value.md#peer-support), the [shared coverage multiplier](speed-value.md#shared-coverage-multiplier), and the Timeline's [evidence support](../timeline/overview.md#evidence-support), each with its own thresholds. The coefficients are not tuned: this is the simplest polynomial that starts at 0, ends at 1, and is flat at both ends.

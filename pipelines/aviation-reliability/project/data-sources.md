# Data sources and reuse

Primary source: US Bureau of Transportation Statistics, Reporting Carrier On-Time
Performance (1987–present). This project selects January 2025 through August 2026.
The official fields page still listed August 2026 as latest on 30 October 2026.
This is a fixed research snapshot, not a live feed.

- Fields: https://www.transtats.bts.gov/Fields.asp?gnoyr_VQ=FGJ
- Releases: https://www.transtats.bts.gov/releaseinfo.asp
- Official archives: https://transtats.bts.gov/PREZIP/
- Reporting scope: https://www.bts.gov/browse-statistical-products-and-data/bts-publications/airline-service-quality-performance-234-time
- Catalog rights metadata: https://catalog.data.gov/dataset/bts-flight-data
- Linked government-works guidance: https://www.usa.gov/government-copyright

The 20 exact archive URLs, response Last-Modified, retrieval timestamp, byte size,
CSV member, ZIP integrity result and SHA256 are in evidence/source-manifest.json.
Selected-column Parquet files have separate hashes and row counts in
evidence/selected-manifest.json. The original monthly ZIPs are reproducible downloads,
excluded from the handoff to avoid duplicating hundreds of megabytes.

## Access and rights assessment

Direct downloads require no account or paid service. Every archive is checked as
a ZIP, and its CSV is parsed without row sampling. The source is the official
Reporting Carrier table, not a third-party Kaggle repack or marketing-carrier table.

The Data.gov BTS Flight Data catalog marks access public and supplies the US
government-works URL as its license field. No dataset-specific Creative Commons
licence accompanied the downloaded archives. We describe the reuse basis as
public federal flight records, retain attribution, and do not relabel them CC0.

Metadata limitation: that catalog record sits under a DHS organization although
it names BTS and points to TranStats. The primary producer is established by
the BTS table and downloads; the catalog alone is not treated as a definitive
row-level licence instrument. USAGov also cautions that not every asset on a
federal website is a government work. This project uses factual flight records,
not third-party images, agency logos or material implying endorsement.

Code written for this project is MIT licensed separately. That code licence
does not change rights in the source data or third-party software.

## Provenance and scope

Use reported flight segments as the unit, not passengers, aircraft, itineraries
or connection journeys. Coverage depends on BTS reporting rules and carriers.
No claim is made that these records cover every US flight. The complete 2025
year supports a descriptive seasonal cycle; Jan–Aug is the matched year comparison.
Source revisions can change future downloads; hashes identify this exact snapshot.

Temporary 503 responses are retried at most twice after the original request,
with a bounded delay. Downloads resume from verified cached archives.

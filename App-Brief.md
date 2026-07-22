---
appName: "Bennett Analytics App"
externalId: "bennett-analytics-app"
infra: "appsApi"
customer: "Internal / Cognite demo (publicdatacdm)"
tier: "Tier 1: Monitoring & reporting"
owner: "mbennett-cdf <michael.bennett@cognite.com>"
userCount: “1"
businessValue: ""
milestones: ""
repoUrl: "https://github.com/mbennett-cdf/Bennett-Analytics-App.git"
userRole: "Operations Analyst industrial facility. The analyst works in a fast paced environment, whey they cannot afford to have three separate apps to accomplish one goal of looking at the asset, viewing timeseries data, and potentially opening a doc. The  analyst starts their shift reviewing night shift reports and alarms; when an anomaly is flagged on a specific asset (e.g. a pump or compressor), investigates its history, current state, and documentation to brief the maintenance team. Works primarily at a desk in an office, occasionally visiting the control room, on a standard desktop or laptop with a large monitor."
currentProblem: "Right after an asset is flagged for review, or a value drops or goes above threshold,  the analyst knows the equipment tag (e.g. PUMP-101) but has to play data detective: log into SAP for open work orders, open a separate historian tool for live sensor data, and dig through a messy SharePoint drive for the P&ID diagram. Because this takes 1-2 hours per asset, they often fall back on outdated Excel spreadsheets, ask colleagues on Teams for tribal knowledge, or make decisions with incomplete data to save time."
oneSentenceStory: "As an Operations Analyst, I want to search for a specific piece of equipment and instantly see its connected time series data, recent work orders, and related documents in one unified view, so that I can quickly understand its status without switching between five different systems."
successCriteria: “The success criteria is met when the analytics app loads work orders, time series data, attached pictures, assets with relationships, location, and last maintenance for the analyst within 10 seconds. This will reduce analyst investigation time from 2 hours to 90 seconds. The analyst is able to investigate 5-6 assets per day. With the analyst app, the user is now able to investigate 12 an hour.  "
userEvidence: “This is for Flows builder cert. I attempted to go through an imaginary scenario with the user.No direct user interview. As a generalized Tier 1 certification app, this is a highly informed assumption based on aggregated experience across dozens of real-world CDF deployments, where the Asset 360 pattern (unifying SAP work orders, historian data, and P&ID files) is consistently the most requested first-value use case."
reviewedSections:
  - appDetails
  - who
  - problem
  - tasksAndSuccess
---

# App Brief — Bennett Analytics App

## App details

- **Customer:** Internal / Cognite demo (publicdatacdm)
- **Tier:** Tier 1: Monitoring & reporting
- **Owner:** mbennett-cdf <michael.bennett@cognite.com>
- **Expected users:** 
- **Business value:** 
- **Milestones:** 
- **Repository:** https://github.com/mbennett-cdf/Bennett-Analytics-App.git
- **App externalId:** bennett-analytics-app
- **Infra:** appsApi

## Who is this app for?

Operations Analyst / Reliability Engineer at an industrial facility. Starts the morning reviewing daily shift reports and alarms; when an anomaly is flagged on a specific asset (e.g. a pump or compressor), investigates its history, current state, and documentation to brief the maintenance team. Works primarily at a desk in an office, occasionally visiting the control room, on a standard desktop or laptop with a large monitor.

## What problem does this solve?

Right after an asset is flagged for review, the analyst knows the equipment tag (e.g. PUMP-101) but has to play data detective: log into SAP for open work orders, open a separate historian tool for live sensor data, and dig through a messy SharePoint drive for the P&ID diagram. Because this takes 1-2 hours per asset, they often fall back on outdated Excel spreadsheets, ask colleagues on Teams for tribal knowledge, or make decisions with incomplete data to save time.

## Tasks and success

**One-sentence story.** As an Operations Analyst, I want to search for a specific piece of equipment and instantly see its connected time series data, recent work orders, and related documents in one unified view, so that I can quickly understand its status without switching between five different systems.

**Success criteria.** The Operations Analyst abandons the old method of opening 3-4 separate siloed applications to investigate a single equipment tag. Measured by a high volume of in-app search queries and the end-to-end flow — search an asset, view a live time-series chart, and open an associated file (manual or P&ID) all from the same dashboard page — reducing investigation time from hours to minutes.

**User evidence.** No direct user interview. As a generalized Tier 1 certification app, this is a highly informed assumption based on aggregated experience across dozens of real-world CDF deployments, where the Asset 360 pattern (unifying SAP work orders, historian data, and P&ID files) is consistently the most requested first-value use case.

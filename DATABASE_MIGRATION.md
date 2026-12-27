# Database & Schema Compatibility Notes

## Primary Database
- **Firebase Realtime Database (RTDB)** is the primary database for this application (low-latency live sync, `.info/connected` presence tracking, and cross-device module locks).
- **Cloud Firestore is not used.** All reads/writes go through `src/services/` against the RTDB instance initialized in `src/config/firebase.js`.


## Preserved Legacy Node (`/molligoda_hospital_data`)
The v2 React upgrade keeps 100% compatibility with the existing single-file app's Realtime Database structure so historical hospital data continues to work without destructive migration:

```json
{
  "molligoda_hospital_data": {
    "clinics": [ { "id": "c_opd", "name": "...", "pin": "1234", "doctor": "...", "schedule": "...", "active": true } ],
    "records": [ { "id": "rec_...", "clinicId": "c_opd", "date": "YYYY-MM-DD", "doctor": "...", "a": 0, "b": 0, "c": 0, "d": 0, "e": 0, "f": 0 } ],
    "wardSettings": { "w_male": {}, "w_female": {} },
    "wardRecords": [ { "id": "ward_w_male_YYYY-MM-DD", "wardId": "w_male", "date": "YYYY-MM-DD", "prev": 0, "admitted": 0, "discharged": 0, "remaining": 0 } ],
    "pkSettings": { "id": "pk_unit", "roomChargeLocal": 2500, "roomChargeForeign": 6000, "treatments": [] },
    "pkRecords": [ { "id": "pk_opd_... | pk_room_...", "type": "outpatient | inpatient_room" } ],
    "updatedAt": "ISO-8601 timestamp"
  }
}
```

## New v2 Nodes (Additive — Do Not Conflict With Legacy Data)
Added incrementally starting in Phase 3 & Phase 4:
- `/users/{uid}` — Role (`admin` | `staff`), approval status (`approved` | `pending` | `disabled`), allowed modules.
- `/accessRequests/{uid}` — Registration request queue awaiting Admin approval.
- `/presence/{uid}` — Online status indicator & `lastSeen` heartbeat timestamp (cleared via `onDisconnect`).
- `/moduleLocks/{moduleKey}` — Cross-device temporary locks for `opd`, `wards`, and `panchakarma`.

## Preserved Domain Rules
- Default Clinic/Ward/Unit IDs: `c_opd`, `c_arthritis`, `c_skin`, `c_diabetes`, `w_male`, `w_female`, `pk_unit`, `t_1`–`t_6`.
- Panchakarma Monthly Registration Letters (excluding `'I'`): `['A','B','C','D','E','F','G','H','J','K','L','M']`.
- Local / foreign single-day and 3-day package pricing + `pkg_followup` (Rs. 0).
- 6 paying rooms locked until `discharged` before admitting another patient.
- Bilingual Sinhala/English print preview, Letterhead mode, and `.gov-table` landscape styling.

# PERMISSIONS (Slice 04, v1)

Default deny. Authorisation is checked on the server for every route and file download. Team ownership always comes from the session. Another team's records return a generic not-found.

## Matrix
| Resource | Team | Admin | Business mentor | Marketing mentor | Technical mentor |
|---|---|---|---|---|---|
| Own submission (links) | read/write while open | read/write | - | - | - |
| Own PDFs (3 kinds) | upload/replace while open, read | read | - | - | - |
| Business Document PDF (any team) | - | read | **read** | - | - |
| Problem-Validation Evidence PDF (any team) | - | read | **read** (D-33) | - | - |
| Marketing Strategy PDF (any team) | - | read | - | read | - |
| GitHub URL + verification status | own | read | - | - | read |
| Design system + UI/UX URL | own | read | read | read | read |
| Scores: Business 0-50 | - | read/override | write | - | - |
| Scores: Validation 0-5 (from Evidence PDF) | - | read/override | write | - | - |
| Scores: Marketing 0-20 | - | read/override | - | write | - |
| Scores: Technical 0-25 | - | read/override | - | - | write |
| Other mentors' scores before publication | - | read | own criteria only | own criteria only | own criteria only |
| Ranking | after publication | always | after publication | after publication | after publication |
| Team names list | - | yes | yes | yes | yes |
| Participant names / check-in metadata | own team names only | yes | no | no | no |
| CSV import, code reset, staff accounts, period, publication, audit | - | yes | - | - | - |

Marketing and Technical rows are least-privilege choices made in Slice 04 and do not contradict D-33; the owner may widen them. Business mentor sees both business-related PDFs and nothing else of the three kinds beyond that.

## Rules
- No access to files by guessing ids: download route verifies role + team/kind in the matrix.
- Team writes require: valid session, period activated and open, own team. After closing everything is read-only for teams; staff scoring remains possible.
- Uploading the Evidence PDF grants no points; only a Business mentor score record does (D-35).
- CSV check-in fields never grant or deny access (D-18, D-34).
- Staff actions are audit logged. Team codes and passwords never appear in logs, errors or audit meta.
- Staff cannot read team codes (not stored); admin can reset a code, shown once.

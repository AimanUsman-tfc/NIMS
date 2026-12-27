# Firestore usage

The database runs on the free plan: 50,000 read units per day, shared by all users, reset at midnight Pacific time (about 1 PM in Pakistan). When it is used up the portal stops for everyone.

## What each screen loads

Queries are in `src/services/portalQueries.ts`, and `src/hooks/usePortalData.ts` decides which screen starts them. A screen that is not open loads nothing.

| Screen | Data |
|---|---|
| Student, start page | room list, own profile |
| Student, lobby | the above, plus own results |
| Student, exam start | questions of that exam's topics only (the full bank if a room topic is not found) |
| Teacher, Results | own rooms, newest 50 own results, live sessions of own tests |
| Teacher, Rooms and Questions | own rooms, own questions |
| Admin, Results | all rooms, newest 50 results, live sessions, teacher list |
| Admin, other tabs | the collections of that tab |

Picking a Test ID loads all results of that test. Export CSV loads every result of the teacher, or of the whole portal for the admin, so use it when needed and not as a refresh.

## Indexes to create

Enterprise edition databases (the type AI Studio creates) have **no indexes by default**. A query without one reads the whole collection, so every student who opens the lobby pays for the results of all students. Create these in the Google Cloud console: Firestore > database > Indexes > Create index, field presence "non-sparse".

| Collection | Fields, in this order | Used by |
|---|---|---|
| `results` | `studentUid` ascending | student lobby (**most important**) |
| `results` | `ownerUid` ascending, `submittedAt` descending | teacher results |
| `results` | `submittedAt` descending | admin results |
| `results` | `testId` ascending | results of one test |

Do not index `questions` or `testRooms` on Enterprise edition. Their documents are small, so reading the collection costs less than one read unit per matching document.

On Standard edition, single-field indexes already exist. Two composite indexes are worth creating: `results` (`ownerUid` ascending, `submittedAt` descending) and `questions` (`topic` ascending, `correctIndex` ascending). Without an index the portal falls back to a larger query and logs a console warning.

A teacher who has rooms created by name and password inside the admin's session is matched by uid, key or email instead of uid alone. No index above covers that, so their results screen reads more. New rooms should be created after signing in with Google.

## Finished exams

A finished exam is stored in the browser first (`src/utils/resultOutbox.ts`) and then uploaded. If the database cannot be reached, it is sent on the next visit in the same browser. Its document id is chosen before the first upload, so sending it again cannot create a second copy. A result the database refuses stays in the browser with a message for the teacher, and does not count as an attempt.

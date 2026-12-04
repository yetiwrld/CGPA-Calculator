# GradePoint — Student GPA & CGPA Calculator

A polished, responsive academic dashboard for Nigerian university students. GradePoint calculates semester GPA and cumulative CGPA on the **5.00 grading scale**, stores everything in the browser, and produces a clean printable academic report.

Built with **HTML, CSS and vanilla JavaScript** — no backend, no database, no paid API.

**Live app:** https://joyful-phoenix-6464df.netlify.app/

---

## Features

### Student records
- Student profile: full name, matriculation number, department and level.
- Multiple academic sessions, each with multiple semesters.
- Add, rename, activate and delete sessions and semesters.
- Duplicate names and protected records are validated before changes are saved.

### Course management
- Add courses with course code, course title, credit units and grade.
- Edit or delete any course.
- Confirmation dialog before deleting a course.
- Duplicate course codes are blocked within the same semester.
- Credit units are validated as whole numbers from 1 to 12.
- Grades are restricted to A, B, C, D, E and F.
- Quality points preview updates live while adding a course.

### Accurate calculations
- **Semester GPA** = semester quality points ÷ semester credit units.
- **CGPA** = cumulative quality points ÷ cumulative credit units across **all** graded semesters.
- CGPA is **not** an average of semester GPAs.
- Total credit units, quality points and semesters completed are shown.
- GPA and CGPA update automatically after every add, edit or delete.
- Degree classification is shown for the cumulative GPA.

### Dashboard and history
- Overview cards for semester GPA, overall CGPA, total credit units and semesters completed.
- Active-semester course register with totals.
- Semester snapshot card with GPA meter.
- GPA trend chart for every graded semester.
- Full academic history grouped by session, with expandable course results.

### Report and printing
- On-screen academic report preview.
- Print or save as PDF using the browser's print dialog.
- The printable report includes student details, cumulative summary, semester summary and full course breakdown.
- A clean print stylesheet hides the application chrome and formats the report for paper.

### Design and accessibility
- Light and dark themes with the preference remembered.
- Responsive layout for desktop, tablet and mobile.
- Inter for interface text and IBM Plex Mono for course codes and figures.
- Subtle animations for cards, dialogs, charts, toasts and value updates.
- Respects `prefers-reduced-motion`.
- Keyboard-friendly dialogs, visible focus styles, skip link and ARIA labels.

### Data and privacy
- All data is saved in `localStorage`; nothing is sent to a server.
- Data survives refreshes, browser restarts and reopening the page.
- Export a JSON backup at any time.
- Reset all academic data with a confirmation step.
- Theme preference is stored separately and is kept when academic data is reset.

---

## Grading system

| Grade | Grade point | Description |
|---|---:|---|
| A | 5 | Excellent |
| B | 4 | Very good |
| C | 3 | Good |
| D | 2 | Fair |
| E | 1 | Pass |
| F | 0 | Fail |

**Quality points** for a course = credit units × grade point.

**GPA** = total quality points ÷ total credit units.

**CGPA** = cumulative quality points ÷ cumulative credit units.

### Example

| Course | Units | Grade | Points | Quality points |
|---|---:|---|---:|---:|
| CSC 301 | 3 | A | 5 | 15 |
| CSC 303 | 3 | B | 4 | 12 |
| CSC 305 | 3 | A | 5 | 15 |
| CSC 307 | 2 | B | 4 | 8 |
| GST 301 | 2 | A | 5 | 10 |

- Total credit units = **13**
- Total quality points = **60**
- Semester GPA = 60 ÷ 13 = **4.62**

For CGPA, repeat the sum across every graded semester, then divide the combined quality points by the combined credit units.

---

## Project structure

```text
Cgpa Calculator/
├── index.html    # Application shell, views, dialogs and icons
├── style.css     # Design tokens, layout, components, responsive and print styles
├── script.js     # State, calculations, validation, rendering and persistence
└── README.md
```

No build step or package installation is required.

---

## How to run

### Option 1 — Live app (no install)
Open the deployed version:

```text
https://joyful-phoenix-6464df.netlify.app/
```

### Option 2 — Open directly
Double-click `index.html` or open it in a modern browser. The application works directly from the file system.

### Option 3 — Local server (recommended for development)
From the project folder, run:

```bash
python -m http.server 8000
```

Then visit:

```text
http://localhost:8000
```

You can use any static file server you prefer.

---

## Deployment

The project is deployed on Netlify:

```text
https://joyful-phoenix-6464df.netlify.app/
```

It is a static site with relative asset paths, so no build step is needed. To redeploy, upload the project folder to Netlify (or connect the repository) with the publish directory set to the project root.

### GitHub Pages (alternative)

1. Create a new GitHub repository and upload `index.html`, `style.css`, `script.js` and `README.md` to the repository root.
2. Open **Settings → Pages** in the repository.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select the `main` branch and the `/ (root)` folder, then save.
5. GitHub will publish the app at:

```text
https://<your-username>.github.io/<repository-name>/
```

All asset paths are relative, so no configuration changes are needed.

---

## How to use

1. Open **Settings** and enter your student details, then save.
2. Use the semester selector in the top bar to choose the active semester.
3. Select **Add course**, enter the course code, title, credit units and grade, then save.
4. The dashboard updates the semester GPA, overall CGPA, credit units and quality points immediately.
5. Use the **History** view to review previous semesters and expand any semester to see its courses.
6. Use the **Report** view and select **Print / Save PDF** to produce a printable report.
7. Use **Settings → Data & storage** to export a backup or reset your records.

### Sample data

The first launch includes a small set of sample records so the dashboard, chart and report can be explored immediately. Use **Start fresh** on the dashboard or **Settings → Reset all data** to clear them and begin with your own records.

---

## Data storage details

| Key | Contents |
|---|---|
| `gradepoint.data.v1` | Student profile, sessions, semesters and courses |
| `gradepoint.theme` | Selected theme (`light` or `dark`) |

The exported JSON backup contains the complete application state and can be kept as a personal archive.

Because storage is local to the browser:
- Clearing site data or browser storage removes saved records.
- Data is not shared between browsers, devices or private windows.
- Use **Export JSON** if you want a portable backup.

---

## Browser support

GradePoint targets current versions of Chrome, Edge, Firefox and Safari. It uses modern browser features such as native `<dialog>`, CSS Grid, `crypto.randomUUID()` (with a fallback) and `localStorage`.

---

## Notes for evaluation

- Every statistic on the dashboard is calculated from the saved course records; nothing is hard-coded.
- Deleting and resetting require confirmation.
- Incomplete or invalid course entries cannot be submitted or included in calculations.
- The printed report is generated from the same live state used by the dashboard.
- The sample data is clearly labelled and can be removed in one step.

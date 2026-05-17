# 📋 Tasks System - Quick Reference

## ONE-MINUTE SETUP

Already integrated! Just test it:

1. Look for **"Tasks" button** on student dashboard (green button in Quick Access)
2. Click it to open Task Levels page
3. See empty state or view levels
4. Click level to see tasks
5. Click back to return to dashboard

---

## WHAT YOU GET

✅ Tasks button on dashboard (with green gradient, soft shadow, hover animation)  
✅ Full Task Levels page  
✅ Empty state with dashed border  
✅ 4-level progression system  
✅ Current level with glow effect  
✅ Locked levels with lock icons  
✅ Task lists per level  
✅ Progress tracking  
✅ Fully responsive

---

## FILES INCLUDED

```
src/student/
├── TaskLevels.jsx         (Main component)
├── TaskLevels.css         (All styling)
└── StudentDashboard.jsx   (Updated with button)
```

---

## BUTTON STYLING

**Location**: Quick Access section on dashboard  
**Default**: Green gradient background  
**Hover**: Darker green, enhanced shadow, lifts up  
**Icon**: ✅ (Checkmark/tasks)  
**Text**: "Tasks"

---

## CUSTOMIZE LEVELS

Edit in `TaskLevels.jsx`:

```jsx
levels: [
  {
    name: "Bronze", // ← Change name
    icon: "🟢", // ← Change emoji
    requiredCoins: 0,
    tasks: ["Task 1", "Task 2", "Task 3"], // ← Change tasks
  },
];
```

---

## CUSTOMIZE COLORS

Edit in `TaskLevels.css`:

```css
/* Green button gradient */
background: linear-gradient(135deg, #f0fdf4, #dcfce7);

/* Current level glow */
box-shadow: 0 0 20px rgba(34, 197, 94, 0.2);

/* Empty state button */
background: linear-gradient(135deg, #3b82f6, #2563eb);
```

---

## CONNECT API

In `TaskLevels.jsx`, uncomment and use:

```jsx
useEffect(() => {
  const fetchTaskData = async () => {
    const response = await fetch(`/api/student/${studentId}/tasks`);
    const data = await response.json();
    setTaskData(data);
  };

  if (studentId) fetchTaskData();
}, [studentId]);
```

---

## RESPONSIVE SIZES

- **Desktop**: 1200px+ (full layout)
- **Tablet**: 600-1199px (adaptive)
- **Mobile**: 400-599px (2-column grid)
- **XSmall**: <400px (stacked)

---

## KEY COMPONENTS

| Component     | Purpose                        |
| ------------- | ------------------------------ |
| Tasks Button  | Click to open Task Levels page |
| Empty State   | Default view when no tasks     |
| View Levels   | Button to show level cards     |
| Level Cards   | Shows 4 levels with status     |
| Current Level | Highlighted with glow effect   |
| Locked Levels | Show lock icon, disabled       |
| Task List     | Shows tasks for selected level |
| Progress Bar  | Shows coins and level progress |

---

## ANIMATIONS

- **Button Hover**: Lift -2px, shadow enhance, shine effect
- **Page Load**: Fade in 400ms
- **Level Selection**: Instant update
- **Current Level**: Infinite glow pulse 2s
- **Details Panel**: Slide up 400ms

---

## COLOR PALETTE

```
Green (Tasks):      #22c55e / #10b981
Blue (Buttons):     #3b82f6 / #2563eb
Gray (Borders):     #e5e7eb
Text Primary:       #1f2937
Text Secondary:     #6b7280
Background:         #ffffff / #f9fafb
```

---

## QUICK CHECKLIST

- [ ] Tasks button visible on dashboard
- [ ] Button has green gradient
- [ ] Hover effect works
- [ ] Click opens Task Levels page
- [ ] Back button returns to dashboard
- [ ] Empty state displays
- [ ] View Levels button works
- [ ] Level cards show all 4 levels
- [ ] Current level has glow
- [ ] Locked levels disabled
- [ ] Task details display on click
- [ ] Mobile responsive
- [ ] No console errors

---

## TROUBLESHOOTING

| Issue                 | Solution                                    |
| --------------------- | ------------------------------------------- |
| Button not showing    | Check StudentDashboard.jsx imports          |
| Navigation broken     | Verify state management in StudentDashboard |
| Styles wrong          | Clear cache, check CSS import               |
| Mobile broken         | Test with DevTools mobile emulation         |
| Animations stuttering | Close tabs, update GPU drivers              |

---

## DATA FORMAT

```javascript
{
  currentLevel: 'Bronze',
  currentLevelIndex: 0,
  totalCoins: 450,
  levelProgress: 45,      // 0-100%
  levels: [
    {
      name: 'Bronze',
      icon: '🟢',
      requiredCoins: 0,
      tasks: ['Task 1', 'Task 2'],
      unlocked: true,
      completed: false,
    },
  ]
}
```

---

## BACKEND API ENDPOINT

**Recommended**:

```
GET /api/student/:studentId/tasks
```

**Returns**:

```json
{
  "currentLevel": "Bronze",
  "currentLevelIndex": 0,
  "totalCoins": 450,
  "levelProgress": 45,
  "levels": [...]
}
```

---

## USAGE IN DASHBOARD

Already integrated! Just render StudentDashboard:

```jsx
import StudentDashboard from "./student/StudentDashboard";

<StudentDashboard studentId="123" />;
```

Tasks button will appear automatically in Quick Access section.

---

**Status**: ✅ Ready to Use | 🚀 No Setup Needed | 📱 Fully Responsive

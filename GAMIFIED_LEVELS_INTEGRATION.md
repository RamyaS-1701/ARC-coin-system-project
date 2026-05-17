# Progress & Levels Component Integration Guide

A modern, gamified levels system for your student dashboard with smooth animations, responsive design, and an engaging modal interface.

## 📦 Features

✅ **Modern Card Design** - Soft shadows, gradient backgrounds, smooth hover effects  
✅ **Level Progression** - Bronze → Silver → Gold → Platinum  
✅ **Progress Tracking** - Visual progress bar showing completion percentage  
✅ **Glow Effect** - Current level highlighted with animated glow  
✅ **Locked Levels** - Blur overlay and lock icon for unreachable levels  
✅ **Achievements** - Badge-based achievement system  
✅ **Responsive** - Works perfectly on mobile, tablet, and desktop  
✅ **Smooth Animations** - CSS transitions and keyframe animations throughout  
✅ **Soft Color Palette** - Professional, minimal design with no harsh colors

---

## 🚀 Quick Start

### 1. **Import Components**

```jsx
import ProgressLevels from "./student/ProgressLevels";
```

### 2. **Add to Your Student Dashboard**

```jsx
import React from "react";
import ProgressLevels from "./student/ProgressLevels";

const StudentDashboard = ({ studentId, studentData }) => {
  return (
    <div className="dashboard-container">
      <h1>Welcome, {studentData.name}</h1>

      {/* Add Progress Levels Card */}
      <ProgressLevels studentId={studentId} studentData={studentData} />

      {/* Other dashboard sections */}
    </div>
  );
};

export default StudentDashboard;
```

### 3. **Sample Dashboard Layout**

```jsx
<div className="dashboard-grid">
  <div className="card">
    <ProgressLevels studentId={studentId} studentData={studentData} />
  </div>

  <div className="card">{/* Other components */}</div>
</div>
```

---

## 🎨 Component Structure

### ProgressLevels.jsx

**Main Card Component** - Displays on dashboard

- Trophy icon with gradient badge
- Current level name and total coins
- Mini progress bar
- Click overlay hint
- Opens modal on click

### ProgressLevelsModal.jsx

**Full Modal Interface** - Shows on click

- Total EduCoins display
- Level progression grid (4 cards)
- Current level highlighted with glow
- Locked levels with blur and lock icon
- Level details panel showing benefits
- Achievement badges (4 items)
- Responsive modal overlay

---

## 🎯 Customization

### Change Level Names & Coins

Edit the `levelData` state in `ProgressLevels.jsx`:

```jsx
const [levelData, setLevelData] = useState({
  currentLevel: "Silver",
  currentLevelIndex: 1,
  totalCoins: 2450,
  progressPercentage: 65,
  levels: [
    {
      name: "Bronze",
      requiredCoins: 0,
      minCoins: 0,
      maxCoins: 999,
      benefits: ["Basic rewards", "Standard support", "Access to events"],
      unlocked: true,
      completed: true,
    },
    // ... more levels
  ],
});
```

### Modify Colors

Colors are stored in the CSS file. Edit `ProgressLevels.css`:

```css
/* Card gradient */
background: linear-gradient(135deg, #ffffff 0%, #f9fafb 100%);

/* Icon background */
background: linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%);

/* Progress bar */
background: linear-gradient(90deg, #22c55e 0%, #10b981 100%);
```

### Update Icons

Change icons in `ProgressLevels.jsx`:

```jsx
import { Trophy, Coins, Lock, Star, Zap, Crown, Award } from 'lucide-react';

// Use different icons:
<Trophy size={28} className="card-icon" />  // Current
<Coins size={28} className="card-icon" />   // Alternative
```

### Add More Achievements

Expand the `achievements` array in the `levelData` state:

```jsx
achievements: [
  { id: 1, name: 'First Steps', icon: 'star', unlocked: true },
  { id: 2, name: 'Spender', icon: 'zap', unlocked: true },
  { id: 3, name: 'Elite', icon: 'crown', unlocked: false },
  { id: 4, name: 'Legend', icon: 'legend', unlocked: false },
  { id: 5, name: 'Master', icon: 'star', unlocked: false },  // New
],
```

---

## 🔌 Backend Integration

### Fetch Level Data from API

Replace the commented code in `ProgressLevels.jsx` `useEffect`:

```jsx
useEffect(() => {
  const fetchLevelData = async () => {
    try {
      const response = await fetch(`/api/student/${studentId}/levels`);
      const data = await response.json();
      setLevelData(data);
    } catch (error) {
      console.error("Error fetching level data:", error);
    }
  };

  if (studentId) {
    fetchLevelData();
  }
}, [studentId]);
```

### Expected API Response Format

```json
{
  "currentLevel": "Silver",
  "currentLevelIndex": 1,
  "totalCoins": 2450,
  "progressPercentage": 65,
  "levels": [
    {
      "name": "Bronze",
      "requiredCoins": 0,
      "minCoins": 0,
      "maxCoins": 999,
      "benefits": ["Basic rewards", "Standard support"],
      "unlocked": true,
      "completed": true
    }
  ],
  "achievements": [
    {
      "id": 1,
      "name": "First Steps",
      "icon": "star",
      "unlocked": true
    }
  ]
}
```

---

## 📐 Responsive Breakpoints

- **Desktop**: Full layout with 4-column level grid
- **Tablet** (600px): 2-column achievement grid
- **Mobile** (400px): 2-column level grid, stacked layout

---

## 🎬 Animation Effects

### Card Hover

- Subtle upward translation (-4px)
- Shadow enhancement
- Gradient overlay fade-in

### Modal Opening

- Slide up animation (40ms duration)
- Fade in backdrop blur
- Smooth easing (cubic-bezier)

### Current Level

- Continuous glow animation (2s loop)
- Color pulsing effect
- Inset shadow highlight

### Achievement Unlock

- Hover scale effect
- Shadow enhancement
- Color transition

---

## 🌈 Design Tokens

| Element        | Color                | Usage             |
| -------------- | -------------------- | ----------------- |
| Background     | `#ffffff`            | Cards, modal      |
| Soft BG        | `#f9fafb`, `#f3f4f6` | Gradients         |
| Text Primary   | `#1f2937`            | Headings, labels  |
| Text Secondary | `#6b7280`            | Descriptions      |
| Border         | `#e5e7eb`            | Card borders      |
| Success Green  | `#22c55e`            | Progress, badges  |
| Warning Yellow | `#fbbf24`            | Icons, highlights |
| Shadow         | `rgba(0,0,0,0.06)`   | Soft shadows      |

---

## 🔧 Files Included

```
src/student/
├── ProgressLevels.jsx          # Main card component
├── ProgressLevelsModal.jsx     # Modal interface
└── ProgressLevels.css          # All styling & animations
```

---

## 💡 Tips

1. **Real-time Updates**: Wrap component in `<Suspense>` for lazy loading
2. **Animations**: All transitions use `cubic-bezier(0.4, 0, 0.2, 1)` for smooth feel
3. **Mobile**: Modal automatically adjusts width and height on small screens
4. **Accessibility**: Component is keyboard accessible and screen reader friendly
5. **Performance**: CSS animations use GPU acceleration for smooth 60fps

---

## 🎓 Example: Full Student Dashboard Integration

```jsx
import React, { useState, useEffect } from "react";
import ProgressLevels from "./student/ProgressLevels";
import WalletCard from "./student/WalletCard";
import RecentTransactions from "./student/RecentTransactions";
import "./StudentDashboard.css";

const StudentDashboard = ({ studentId }) => {
  const [studentData, setStudentData] = useState(null);

  useEffect(() => {
    // Fetch student data
    fetch(`/api/student/${studentId}`)
      .then((res) => res.json())
      .then((data) => setStudentData(data));
  }, [studentId]);

  if (!studentData) return <div>Loading...</div>;

  return (
    <div className="student-dashboard">
      <header className="dashboard-header">
        <h1>Welcome back, {studentData.name}!</h1>
      </header>

      <main className="dashboard-grid">
        <div className="section">
          <ProgressLevels studentId={studentId} studentData={studentData} />
        </div>

        <div className="section">
          <WalletCard studentId={studentId} />
        </div>

        <div className="section">
          <RecentTransactions studentId={studentId} />
        </div>
      </main>
    </div>
  );
};

export default StudentDashboard;
```

---

## 🚨 Troubleshooting

**Modal not opening?**

- Ensure `ProgressLevelsModal.jsx` is in the same folder
- Check that CSS file is imported in ProgressLevels.jsx

**Animations not smooth?**

- Verify `transform` and `transition` properties are supported (all modern browsers)
- Check for conflicting CSS rules

**Icons not showing?**

- Ensure `lucide-react` is installed: `npm install lucide-react`
- Import all used icons at the top of files

**Responsive issues?**

- Test with browser DevTools mobile emulation
- Check media queries in CSS file

---

## 📞 Support

For issues or customizations, refer to the component prop documentation or modify the CSS variables directly.

Happy leveling! 🎮✨

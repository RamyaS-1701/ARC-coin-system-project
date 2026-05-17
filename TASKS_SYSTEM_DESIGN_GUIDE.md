# 📋 Tasks System - Visual Design Guide

## 🎨 Complete UI Layout & Appearance

### Dashboard View - Tasks Button

```
┌─────────────────────────────────────────────────┐
│                   DASHBOARD                     │
├─────────────────────────────────────────────────┤
│                                                 │
│  Quick Access                                   │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐      │
│  │    ✅    │  │   🍽️    │  │   📚    │      │
│  │  Tasks   │  │ Canteen  │  │ Library  │      │
│  └──────────┘  └──────────┘  └──────────┘      │
│       ↑                                         │
│   GREEN BUTTON                                  │
│   Soft Shadow                                   │
│   Hover: Lifts up, darker green                │
│                                                 │
└─────────────────────────────────────────────────┘
```

**Button Features**:

- Rounded corners (12px)
- Green gradient (light → medium)
- Soft shadow below
- Hover: Lifts -2px, gradient darkens, shadow enhances
- Shine animation on hover
- Click → Navigates to Task Levels page

---

### Task Levels Page - Empty State (First Time)

```
╔═════════════════════════════════════════════════╗
║  Task Levels              ← Back                ║
║  Complete activities to unlock levels           ║
╠═════════════════════════════════════════════════╣
║                                                 ║
║  Current Level: Bronze    💰 450 coins         ║
║  ████░░░░░░░░░░░░░░░░░ 45% to next level     ║
║                                                 ║
╠═════════════════════════════════════════════════╣
║                                                 ║
║            ┌─────────────────────────────┐     ║
║            │                             │     ║
║            │           📋               │     ║
║            │                             │     ║
║            │  No tasks unlocked yet      │     ║
║            │  Complete activities to    │     ║
║            │  unlock levels             │     ║
║            │                             │     ║
║            │  [View Levels →]            │     ║
║            │                             │     ║
║            └─────────────────────────────┘     ║
║                                                 ║
║                 Dashed border                   ║
║                 Centered card                   ║
║                                                 ║
╚═════════════════════════════════════════════════╝
```

**Empty State Card**:

- Dashed border (2px, light blue-gray)
- Soft outline
- Centered content
- Icon: 64px (📋)
- Heading: 20px, bold
- Description: 13px, gray
- Button: Blue gradient, soft shadow

---

### Task Levels Page - Levels View

```
╔═════════════════════════════════════════════════╗
║  Task Levels              ← Back                ║
║  Complete activities to unlock levels           ║
╠═════════════════════════════════════════════════╣
║                                                 ║
║  Current Level: Bronze    💰 450 coins         ║
║  ████░░░░░░░░░░░░░░░░░ 45% to next level     ║
║                                                 ║
╠═════════════════════════════════════════════════╣
║                                                 ║
║  Available Levels                               ║
║                                                 ║
║  ┌────────────┐  ┌────────────┐  ┌──────────┐  │
║  │     🟢     │  │ 🔒  🔵     │  │ 🔒  🟣   │  │
║  │  Bronze    │  │   Silver   │  │   Gold   │  │
║  │ 0 coins    │  │ 1K coins   │  │2.5K coins│  │
║  │ CURRENT    │  │            │  │          │  │
║  └────────────┘  └────────────┘  └──────────┘  │
║       ↑                                         │
║   GLOWING                                       │
║   Green border + shadow pulse                  │
║                                                 ║
║  ┌────────────┐                                 │
║  │ 🔒  🟡     │                                 │
║  │ Platinum   │                                 │
║  │5K coins    │                                 │
║  └────────────┘                                 │
║                                                 ║
╠═════════════════════════════════════════════════╣
║                                                 ║
║  LEVEL DETAILS - Bronze (Selected)              ║
║                                                 ║
║  🟢 Bronze Level                                ║
║  Requires 0 coins                               ║
║                                                 ║
║  📝 TASKS TO COMPLETE                           ║
║  ☐ Complete first attendance                   ║
║  ☐ Make first canteen purchase                 ║
║  ☐ Visit library                               ║
║                                                 ║
╚═════════════════════════════════════════════════╝
```

---

## 🎯 Component States

### Level Card States

#### 1. **Current Level** (Active/In Progress)

```
┌──────────────────┐
│ GLOW EFFECT ✨    │
│                  │
│      🟢          │ ← 40px emoji
│                  │
│     Bronze       │ ← 16px, bold
│   0 coins        │ ← 12px, gray
│                  │
│   CURRENT        │ ← Badge
└──────────────────┘

Styling:
- Green gradient background (#f0fdf4 → #dcfce7)
- Green border (#22c55e)
- Infinite glow animation (2s pulse)
- Box shadow: inset + outer glow
- No lock icon
```

#### 2. **Locked Level**

```
┌──────────────────┐
│ 🔒               │ ← Red badge top-right
│      🔵          │
│                  │
│     Silver       │
│  1,000 coins     │
│                  │
└──────────────────┘

Styling:
- 60% opacity
- Gray/muted colors
- Cursor: not-allowed
- Lock icon badge (red, 32px)
- Disabled hover
```

#### 3. **Completed Level** (Past)

```
┌──────────────────┐
│ • (green dot)    │ ← Top-right indicator
│      🟢          │
│                  │
│     Bronze       │
│   0 coins        │
│ ✓ Completed      │ ← Badge
└──────────────────┘

Styling:
- Normal opacity
- Slightly faded gray
- Blue badge
- Clickable
```

---

## 🎬 Page Transitions

```
User on Dashboard
        ↓
    Sees Tasks Button (Green gradient)
        ↓
    Hovers over button (Lifts -2px, darkens)
        ↓
    Clicks button
        ↓
[Fade out dashboard] [Fade in Task Levels page]
    (400ms animation)
        ↓
    Sees empty state (Dashes border card)
        ↓
    Clicks "View Levels"
        ↓
[Empty state fades] [Level cards appear]
    (400ms fade)
        ↓
    Clicks a level
        ↓
[Details panel slides up] (400ms slide)
        ↓
    Clicks back button
        ↓
[Fade out Task Levels] [Fade in Dashboard]
    (400ms animation)
```

---

## 📐 Spacing & Layout System

### Card Spacing

```
Padding:          20px (cards), 48px (empty state)
Border Radius:    14px (level cards), 16px (panels)
Gap between cards: 16px
Border:           2px solid
```

### Progress Bar

```
Height:           8px
Border radius:    4px
Fill animation:   800ms cubic-bezier
Background:       #e5e7eb (light gray)
Fill:             #22c55e → #10b981 (green gradient)
```

### Typography Scale

```
Headers:          20-28px, weight 700
Subheaders:       14-16px, weight 600
Body:             13-14px, weight 400-600
Labels:           11-12px, weight 600-700
```

### Color Palette

```
Primary Green:    #22c55e
Green Dark:       #10b981
Green Light:      #dcfce7 (background)
Blue (Buttons):   #3b82f6
Blue Dark:        #2563eb
Gray (Border):    #e5e7eb
Gray (Text):      #6b7280, #9ca3af
Background:       #ffffff, #f9fafb, #f3f4f6
```

### Shadow System

```
Light:   0 4px 12px rgba(0,0,0,0.06)
Medium:  0 8px 16px rgba(0,0,0,0.08)
Heavy:   0 12px 24px rgba(0,0,0,0.1)
Glow:    0 0 20px rgba(34,197,94,0.2)
Inset:   inset 0 0 20px rgba(34,197,94,0.05)
```

---

## ✨ Animation Timings

### Button Animations

```
Hover Lift:       300ms cubic-bezier(0.4, 0, 0.2, 1)
Shine Effect:     600ms ease (left -100% → 100%)
Shadow Enhance:   300ms ease
```

### Page Animations

```
Fade In/Out:      400ms ease
Slide Up:         400ms cubic-bezier(0.4, 0, 0.2, 1)
Glow Pulse:       2000ms infinite ease-in-out
Progress Bar:     800ms cubic-bezier(0.4, 0, 0.2, 1)
```

---

## 📱 Responsive Breakpoints

### Desktop (1200px+)

```
Level grid:       4 columns (160px each)
Card padding:     20px
Font sizes:       Normal (20px → 11px)
Gaps:             16px
Button size:      Normal
```

### Tablet (768-1199px)

```
Level grid:       auto-fit, minmax(140px)
Card padding:     16px
Font sizes:       -1-2px
Gaps:             12px
Button size:      Normal
Layout:           Responsive grid
```

### Mobile (480-767px)

```
Level grid:       2 columns
Card padding:     12px
Font sizes:       -2-3px
Gaps:             10px
Button size:      Fit container
Layout:           Stacked sections
```

### Extra Small (<480px)

```
Level grid:       2 columns (compact)
Card padding:     8-12px
Font sizes:       Minimal
Gaps:             8px
Button size:      Full width or fit
Layout:           Maximum stacking
```

---

## 🎯 Empty State Details

```
┌─────────────────────────────────────┐
│                                     │
│             📋 (64px)               │
│                                     │
│   No tasks unlocked yet             │ ← 20px bold
│                                     │
│   Complete activities to unlock     │ ← 13px gray
│   levels                            │
│                                     │
│   ┌─────────────────────────────┐   │
│   │ [✓] View Levels          [→]│   │ ← Button
│   └─────────────────────────────┘   │
│                                     │
└─────────────────────────────────────┘

Border:   2px dashed #cbd5e1
BG:       #ffffff
Radius:   16px
Padding:  48px 32px
Max-w:    400px
Hover:    Border color → #94a3b8, shadow enhance
```

---

## 🔄 Task List Display

```
Level Details Panel:

📝 TASKS TO COMPLETE

☐ Complete first attendance        ← Light gray bg, hover: slide right
☐ Make first canteen purchase
☐ Visit library

Each item:
- Padding: 12px 14px
- Background: #f9fafb
- Radius: 10px
- Checkbox: ☐ (unchecked) or ☑ (checked)
- Hover: BG → #f3f4f6, translate X +4px
- Font: 13px
```

---

## 🌟 Current Level Glow Effect

```
Animation: glow-pulse (2s infinite)

Timeline:
0%    → box-shadow: 0 0 20px rgba(34,197,94,0.2)
50%   → box-shadow: 0 0 30px rgba(34,197,94,0.3)
100%  → box-shadow: 0 0 20px rgba(34,197,94,0.2)

Plus inset shadow:
inset 0 0 20px rgba(34,197,94,0.05) at 50%
inset 0 0 30px rgba(34,197,94,0.08) at 50%
```

---

## 📊 Grid Layouts

### Desktop Level Grid

```
[Bronze] [Silver] [Gold] [Platinum]
160px    160px   160px   160px
Gap: 16px
Total width: auto-fit
```

### Mobile Level Grid

```
[Bronze]  [Silver]
[Gold]    [Platinum]
Min: 120px per column
Gap: 10px
```

---

## 🎯 Design Principles Applied

✅ **Minimalism** - Clean, essential elements only  
✅ **Hierarchy** - Clear visual priorities  
✅ **Soft Aesthetics** - No harsh borders/colors  
✅ **Smooth Motion** - All transitions use cubic-bezier  
✅ **Color Psychology** - Green for tasks, blue for actions  
✅ **Accessibility** - Good contrast, clear labels  
✅ **Responsive** - Adapts to all screen sizes  
✅ **Performance** - GPU-accelerated animations

---

This design creates a professional, modern task management experience that feels intuitive and engaging. 📋✨

# Progress & Levels - Visual Design Preview

## 📱 Component Layout & Appearance

### 1. Dashboard Card (Closed State)

```
┌─────────────────────────────────────────────────────┐
│                                                     │
│  🏆   Progress & Levels                             │
│       Silver • 2,450 coins                          │
│                                                     │
│  ████████████░░░░░░░░░░░░ 65% to next level        │
│                                                     │
│                                    Click to view... │
│                                                     │
└─────────────────────────────────────────────────────┘
```

**Features:**

- Rounded corners (16px)
- Soft gradient background (#f9fafb to #ffffff)
- Golden trophy icon in colored badge
- Subtle shadow (0 4px 16px)
- Hover effect: lifts up (-4px), shadow enhances
- Mini progress bar with green gradient

---

### 2. Modal - Full View (Opened State)

```
╔════════════════════════════════════════════════════════╗
║  Your Progress Journey                            ✕   ║
║  Unlock rewards as you climb the levels               ║
╠════════════════════════════════════════════════════════╣
║                                                        ║
║  Total EduCoins: 💰 2,450                            ║
║                                                        ║
╠════════════════════════════════════════════════════════╣
║                                                        ║
║  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐
║  │    1     │  │    2✓    │  │ 🔒 3     │  │ 🔒 4     │
║  │ Bronze   │  │ Silver✓  │  │ Gold     │  │Platinum  │
║  │ 0 coins  │  │1K coins  │  │2.5K coins│  │5K coins  │
║  └──────────┘  └──────────┘  └──────────┘  └──────────┘
║       ^              ^ (CURRENT - GLOWING)
║       └─ Completed
║
║  ═══════════════════════════════════════════════════════
║  LEVEL DETAILS - Silver (Selected)
║
║  ┌─────────────────────────────────────────────────────┐
║  │ 2        Silver                                     │
║  │ Requires 1,000 coins                                │
║  │                                                     │
║  │ 📈 UNLOCKABLE BENEFITS                              │
║  │ • Enhanced rewards                                  │
║  │ • Priority support                                  │
║  │ • Special access                                    │
║  └─────────────────────────────────────────────────────┘
║  ═══════════════════════════════════════════════════════
║
║  🏅 ACHIEVEMENTS
║  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐
║  │   ⭐     │  │   ⚡     │  │   🔒👑   │  │   🔒🏆   │
║  │First Step│  │ Spender  │  │   Elite  │  │  Legend  │
║  └──────────┘  └──────────┘  └──────────┘  └──────────┘
║   Unlocked     Unlocked      Locked       Locked
║
╠════════════════════════════════════════════════════════╣
║  Keep earning coins to level up and unlock exclusive  ║
║  rewards!                                              ║
╚════════════════════════════════════════════════════════╝
```

---

## 🎨 Color Palette & Design Tokens

### Background Colors

```
Primary Background:    #ffffff (White)
Light Background:      #f9fafb (Off-white)
Secondary Background:  #f3f4f6 (Light gray)
Soft Background:       #f8fafc (Light blue-gray)
```

### Text Colors

```
Heading/Primary:       #1f2937 (Dark gray)
Secondary:             #6b7280 (Medium gray)
Tertiary:              #9ca3af (Light gray)
Disabled:              #d1d5db (Pale gray)
```

### Accent Colors

```
Success/Progress:      #22c55e (Green)
Success Hover:         #10b981 (Dark green)
Warning/Icon:          #fbbf24 (Amber)
Warning Hover:         #f59e0b (Darker amber)
Error/Locked:          #ef4444 (Red)
Info/Badge:            #3b82f6 (Blue)
```

### Shadow System

```
Light Shadow:   box-shadow: 0 4px 16px rgba(0, 0, 0, 0.06)
Medium Shadow:  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.1)
Heavy Shadow:   box-shadow: 0 20px 60px rgba(0, 0, 0, 0.15)
Glow Effect:    box-shadow: 0 0 30px rgba(34, 197, 94, 0.3)
```

### Border Styling

```
Default Border:    1px solid rgba(107, 114, 128, 0.08)
Soft Border:       2px solid #e5e7eb
Active Border:     2px solid var(--level-color)
Success Border:    2px solid #22c55e
```

---

## ✨ Animation Effects

### 1. Card Hover Animation

```
Trigger: Mouse hover on ProgressLevels card

Timeline:
0ms      → Normal state
300ms    → Translate Y: -4px
          → Box shadow enhanced (0 12px 32px)
          → Gradient overlay fades in (opacity: 1)

Easing: cubic-bezier(0.4, 0, 0.2, 1)
```

### 2. Modal Open Animation

```
Trigger: Click on card

Timeline:
0ms      → Overlay opacity: 0
          → Modal opacity: 0, translateY: -48%
400ms    → Overlay opacity: 1 (backdrop blur)
          → Modal opacity: 1, translateY: -50%

Easing: cubic-bezier(0.4, 0, 0.2, 1)
```

### 3. Current Level Glow Animation

```
Trigger: On modal load (continuous loop)

Timeline:
0%   → box-shadow: 0 0 20px rgba(34, 197, 94, 0.2)
50%  → box-shadow: 0 0 30px rgba(34, 197, 94, 0.3)
100% → box-shadow: 0 0 20px rgba(34, 197, 94, 0.2)

Duration: 2s
Iteration: Infinite
Easing: ease-in-out
```

### 4. Progress Bar Animation

```
Trigger: Initial load, level update

Type: Width transition
From: 0%
To: Current percentage
Duration: 600ms
Easing: cubic-bezier(0.4, 0, 0.2, 1)
```

### 5. Achievement Hover

```
Trigger: Mouse hover on achievement item

Timeline:
0ms   → translateY: 0px
200ms → translateY: -2px
        → box-shadow enhanced

Easing: ease
```

---

## 📐 Spacing & Layout System

### Card Spacing (Main Card)

```
Padding:          20px (all sides)
Gap between items: 12-16px
Border radius:    16px
Min height:       140px
```

### Modal Spacing

```
Header padding:      24px
Content padding:     20-24px
Grid gap:           12-16px
Border radius:      20px (main), 14px (sub-elements)
Max width:          800px
```

### Typography Scale

```
Headings (h2):      24px | Weight: 700 | Line-height: 1.3
Headings (h3):      18px | Weight: 600 | Line-height: 1.4
Headings (h4):      15px | Weight: 600 | Line-height: 1.5
Body/Large:         14px | Weight: 500 | Line-height: 1.6
Body/Normal:        13px | Weight: 400 | Line-height: 1.6
Labels/Small:       12px | Weight: 600 | Line-height: 1.5
Captions/Extra:     11px | Weight: 500 | Line-height: 1.4

Font Family: 'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI'
```

---

## 📱 Responsive Breakpoints

### Desktop (1200px+)

- Modal: 800px width
- Levels grid: 4 columns (140px each)
- Achievements grid: 4 columns
- Full spacing preserved

### Tablet (600px - 1199px)

```
Modal:              95% width, auto height
Levels grid:        auto-fit with minmax(120px)
Achievements grid:  4 columns → 2 columns transition
Padding reduction:  24px → 16px
```

### Mobile (400px - 599px)

```
Modal:              95% width, 95vh max-height
Levels grid:        2 columns
Achievements grid:  2 columns
Card padding:       12px
Font sizes:         -1-2px reduction
Gap reduction:      16px → 12px
```

### Extra Small (<400px)

```
Modal:              95% width
Levels:             2 columns (smaller)
Achievements:       2 columns
Very tight spacing
Font sizes:         Reduced further
```

---

## 🎯 Level Card States

### 1. Locked State

```
┌──────────────────┐
│ BLUR OVERLAY     │ ← Semi-transparent dark overlay
│ 🔒               │ ← Lock icon centered
│                  │
│ Level 3          │ (visible but muted beneath)
│ Gold             │
│ 2.5K coins       │
└──────────────────┘

Opacity: 0.6
Cursor: not-allowed
```

### 2. Current Level (Active)

```
┌──────────────────┐
│ GLOW EFFECT ✨    │ ← Continuous animation
│                  │
│ 2 ✓              │ ← Current badge (green)
│ Silver           │
│ 1K coins         │
│ ████████████░░░░ │ ← Progress bar
│ 65%              │
└──────────────────┘

Border color: #22c55e
Background: Gradient to light green
Box shadow: Animated glow (0 0 30px rgba(...))
```

### 3. Completed Level

```
┌──────────────────┐
│ •                │ ← Small green dot (top-right)
│                  │
│ 1                │
│ Bronze           │ ← Completed badge (blue)
│ 0 coins          │
│ ✓ Completed      │
└──────────────────┘

Opacity: Normal (1.0)
Background: Slightly faded
Cursor: pointer (clickable)
```

---

## 🔄 Modal Interaction Flow

```
User Views Dashboard
         ↓
    [Card Visible]
         ↓
   User Hovers
         ↓
  [Card Lifts Up] ← Animation
         ↓
   User Clicks
         ↓
[Modal Slides Up] ← Animation
Overlay Fades In ← Animation
         ↓
User Views Level Details
         ↓
User Clicks Different Level
         ↓
[Details Update] ← Instant update
         ↓
User Clicks Close/Overlay
         ↓
[Modal Slides Down] ← Animation
Overlay Fades Out ← Animation
         ↓
Back to Dashboard View
```

---

## 📊 Layout Examples

### Example 1: Desktop Student Dashboard

```
┌─────────────────────────────────────────────────────────┐
│ Welcome back, Student Name!                             │
└─────────────────────────────────────────────────────────┘

┌────────────────────────┐  ┌────────────────────────┐
│  Progress & Levels     │  │   Recent Activity      │
│  🏆                    │  │                        │
│  Silver • 2,450 coins  │  │  Transaction 1         │
│  ░░░░░░░░░░░░░░░ 65%   │  │  Transaction 2         │
└────────────────────────┘  │  Transaction 3         │
                            └────────────────────────┘

┌────────────────────────┐  ┌────────────────────────┐
│   Wallet Balance       │  │   Achievements         │
│   $500.50              │  │   ⭐ ⚡ 🔒 🔒         │
└────────────────────────┘  └────────────────────────┘
```

### Example 2: Mobile View

```
┌─────────────────────┐
│ Welcome, Student!   │
└─────────────────────┘

┌─────────────────────┐
│ Progress & Levels   │
│   🏆                │
│ Silver • 2,450 coins│
│ ░░░░░░░░░░░░░░░░   │
│ 65% to next level   │
└─────────────────────┘

┌─────────────────────┐
│ Recent Activity     │
│ Transaction 1       │
│ Transaction 2       │
└─────────────────────┘

┌─────────────────────┐
│ Wallet: $500.50     │
└─────────────────────┘
```

---

## 🌟 Key Design Principles Applied

✅ **Minimalism** - Clean layout, essential elements only  
✅ **Hierarchy** - Clear visual priority (current > upcoming > locked)  
✅ **Soft Aesthetics** - No harsh borders, rounded corners everywhere  
✅ **Smooth Motion** - All transitions use cubic-bezier timing  
✅ **Color Psychology** - Green for progress, gold for rewards, gray for locked  
✅ **Accessibility** - Good contrast, clear labels, keyboard support  
✅ **Responsive** - Adapts gracefully to all screen sizes  
✅ **Performance** - GPU-accelerated animations, optimized reflows

---

This design creates an engaging, modern gamification experience that feels premium and professional while remaining simple and intuitive. 🎮✨

# 🎮 Gamified Levels - Quick Reference Card

## ONE-MINUTE SETUP

```jsx
// 1. Import
import ProgressLevels from "./student/ProgressLevels";

// 2. Add to your component
<ProgressLevels studentId="123" studentData={data} />;

// 3. Done! 🎉
```

---

## FILE LOCATIONS

```
src/student/ProgressLevels.jsx
src/student/ProgressLevelsModal.jsx
src/student/ProgressLevels.css
```

---

## COMPONENT PROPS

```jsx
<ProgressLevels
  studentId="unique-id" // Required: Student ID
  studentData={{
    // Optional: Student info
    name: "John",
    // ... other data
  }}
/>
```

---

## CUSTOMIZE LEVELS

Edit in `ProgressLevels.jsx`:

```jsx
const [levelData] = useState({
  levels: [
    { name: 'Bronze', requiredCoins: 0, ... },
    { name: 'Silver', requiredCoins: 1000, ... },
    { name: 'Gold', requiredCoins: 2500, ... },
    { name: 'Platinum', requiredCoins: 5000, ... },
  ]
});
```

---

## CUSTOMIZE COLORS

Edit in `ProgressLevels.css`:

```css
/* Card icon */
background: linear-gradient(135deg, #YOUR_COLOR_1, #YOUR_COLOR_2);

/* Progress bar */
background: linear-gradient(90deg, #GREEN_1, #GREEN_2);

/* Background */
background: linear-gradient(135deg, #BG_1, #BG_2);
```

---

## CUSTOMIZE ICON

Edit in `ProgressLevels.jsx`:

```jsx
import { Trophy, Coins, Star, Award } from 'lucide-react';

// Use any icon:
<Trophy size={28} />  // Current
<Coins size={28} />   // Alternative
<Star size={28} />    // Alternative
<Award size={28} />   // Alternative
```

---

## CONNECT API

Edit in `ProgressLevels.jsx`:

```jsx
useEffect(() => {
  const fetchLevelData = async () => {
    const response = await fetch(`/api/student/${studentId}/levels`);
    const data = await response.json();
    setLevelData(data);
  };

  if (studentId) fetchLevelData();
}, [studentId]);
```

---

## COLOR TOKENS

```
Primary:    #1f2937
Secondary:  #6b7280
Success:    #22c55e
Warning:    #fbbf24
Background: #ffffff, #f9fafb
Border:     #e5e7eb
Shadow:     rgba(0,0,0,0.06)
```

---

## KEY ANIMATIONS

```
Card Hover:    300ms lift, shadow expand
Modal Open:    400ms slide-up + fade
Glow Effect:   2s infinite pulse
Progress Bar:  600ms width animation
```

---

## RESPONSIVE SIZES

```
Desktop:  1200px+  (4-column grid)
Tablet:   600-1199 (responsive)
Mobile:   400-599  (2-column grid)
XSmall:   <400px   (stacked)
```

---

## QUICK CHECKLIST

- [ ] Files copied to src/student/
- [ ] Component imported
- [ ] Props passed correctly
- [ ] Tested on desktop
- [ ] Tested on mobile
- [ ] Colors customized
- [ ] Levels updated
- [ ] API connected
- [ ] Ready to deploy

---

## TROUBLESHOOTING

| Issue               | Solution                               |
| ------------------- | -------------------------------------- |
| Modal not opening   | Check file paths and onClick handler   |
| Styles not applying | Import CSS in ProgressLevels.jsx       |
| Icons missing       | `npm install lucide-react`             |
| Mobile broken       | Test with DevTools mobile emulation    |
| Animations lag      | Close browser tabs, update GPU drivers |

---

## DESIGN SPECS

- **Font**: Poppins
- **Border Radius**: 16px (cards), 20px (modal)
- **Shadows**: 0 4px 16px rgba(0,0,0,0.06)
- **Spacing**: 12/16/20/24/32px
- **Easing**: cubic-bezier(0.4, 0, 0.2, 1)

---

## WHAT'S INCLUDED

✅ Main card component  
✅ Full modal interface  
✅ Complete styling  
✅ Animations  
✅ Example dashboard  
✅ Documentation (4 guides)

---

## NEXT STEPS

1. Import component
2. Add to dashboard
3. Test it out
4. Customize colors/levels
5. Connect backend
6. Deploy

---

## DOCUMENTATION

- **Integration Guide**: `GAMIFIED_LEVELS_INTEGRATION.md`
- **Design Preview**: `GAMIFIED_LEVELS_DESIGN_PREVIEW.md`
- **Quick Setup**: `GAMIFIED_LEVELS_QUICK_SETUP.md`
- **Delivery Summary**: `GAMIFIED_LEVELS_DELIVERY_SUMMARY.md`

---

## FEATURES

✅ Modern card design  
✅ Level progression  
✅ Progress tracking  
✅ Glow effects  
✅ Locked levels  
✅ Achievements  
✅ Soft colors  
✅ Responsive  
✅ Smooth animations  
✅ Production ready

---

**Start using in 60 seconds. Customize in 5 minutes. Deploy today.** 🚀

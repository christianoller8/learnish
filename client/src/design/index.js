// Public API of the design system (frozen after wave A). Import from 'design' paths relative to src:
//   import { Button, Sticker, Icon } from '../../design/index.js';
export { Icon, IconSprite, Shape } from './icons/Icon.jsx';
export { ICONS, SHAPES } from './icons/paths.js';
export { SKILLS, SKILL_ORDER, skillMeta, skillVar, skillTintVar, faceVar, onFaceVar } from './skills.js';
export { Button } from './ui/Button.jsx';
export { Card, SectionHead } from './ui/Card.jsx';
export { ComponentChip, Pill, XpTag, Disc, Kbd, Coin, Flame } from './ui/Tags.jsx';
export { Progress, Ring, AnimatedNumber } from './ui/Progress.jsx';
export { Sticker, Slot, stickerTilt, FOIL_VARIANTS } from './ui/Sticker.jsx';
export { Dialog, ConfirmDialog } from './ui/Dialog.jsx';
export { ToastRegion } from './ui/Toast.jsx';
export { Tabs, tabId, tabPanelId } from './ui/Tabs.jsx';
export { Skeleton, EmptyState, Banner } from './ui/Feedback.jsx';
export { Field, TextField, Select, Switch, SegmentedControl } from './ui/Field.jsx';
export { Tooltip } from './ui/Tooltip.jsx';
export { TimerChip, timerTone } from './ui/TimerChip.jsx';
export { Menu } from './ui/Menu.jsx';
export { Sheet } from './ui/Sheet.jsx';

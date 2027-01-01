import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "../auth/AuthContext";
import { getSettings, updateSettings } from "../../services/api/settings";
import { queryKeys } from "../../services/api/queryKeys";
import type { Language } from "../../types/api";

const AR: Record<string, string> = {
  // Developer contact & Android release
  "Developer & Contact": "المطور ووسائل التواصل",
  "Hamid Alhaj": "حميد الحاج",
  "Full-Stack Developer": "مطور متكامل",
  "Salamiyah, Syria": "سلمية، سوريا",
  "Phone / WhatsApp": "الهاتف / واتساب",
  Portfolio: "المعرض الشخصي",
  "LinkedIn profile": "ملف LinkedIn",
  "Contact on WhatsApp": "تواصل عبر واتساب",
  WhatsApp: "واتساب",
  GitHub: "GitHub",
  LinkedIn: "LinkedIn",
  X: "X",
  "Android app": "تطبيق أندرويد",
  "Install the latest 2027 Planner Android app.":
    "ثبّت أحدث نسخة من تطبيق مخطط 2027 على أندرويد.",
  "Android download will appear here when the APK release is available.":
    "سيظهر رابط التحميل هنا عند توفر إصدار APK.",
  Dashboard: "لوحة التحكم",
  Goals: "الأهداف",
  Tasks: "المهام",
  Calendar: "التقويم",
  "Time Tracking": "تتبع الوقت",
  "Recurring Tasks": "المهام المتكررة",
  Roadmap: "خارطة الطريق",
  Settings: "الإعدادات",
  "2027 Map": "خريطة 2027",
  "Focused planning for 2027": "تخطيط منظم لعام 2027",
  "Main navigation": "التنقل الرئيسي",
  "Open navigation menu": "فتح قائمة التنقل",
  "Close navigation menu": "إغلاق قائمة التنقل",
  "Navigation menu": "قائمة التنقل",
  "Signed in as": "تم تسجيل الدخول باسم",
  Account: "الحساب",
  "Account menu": "قائمة الحساب",
  "Sign out": "تسجيل الخروج",
  "Signing out...": "جارٍ تسجيل الخروج...",
  Appearance: "المظهر",
  "Planner year": "سنة المخطط",
  "Loading settings...": "جارٍ تحميل الإعدادات...",
  "Unable to load settings": "تعذر تحميل الإعدادات",
  "Preferences are stored in PostgreSQL through the Settings API and applied across the whole application.":
    "تُحفظ التفضيلات في قاعدة البيانات وتُطبّق على كامل التطبيق.",
  "Choose a theme. Selecting one saves it immediately and applies it across every page and dialog.":
    "اختر المظهر المناسب. يتم حفظ اختيارك وتطبيقه مباشرة على جميع الصفحات والنوافذ.",
  "Saving theme...": "جارٍ حفظ المظهر...",
  "Bright surfaces with deep green accents.":
    "ألوان فاتحة مع لمسات خضراء داكنة.",
  "Low-light surfaces with the same semantic tokens.":
    "ألوان داكنة مريحة مع الحفاظ على هوية التطبيق.",
  Light: "فاتح",
  Dark: "داكن",
  Active: "مفعّل",
  "Theme preference saved.": "تم حفظ إعداد المظهر.",
  "Could not save theme:": "تعذر حفظ المظهر:",
  "Your previous theme was restored. Select a theme to try again.":
    "تمت استعادة المظهر السابق. اختر مرة أخرى للمحاولة.",
  "The preference is persisted via": "يتم حفظ هذا الإعداد عبر",
  "This planner is scoped to 2027. The planner year stored by the settings API is":
    "هذا المخطط مخصص لعام 2027. السنة المحفوظة في الإعدادات هي",
  "Fixed for this planner": "ثابتة لهذا المخطط",
  Language: "اللغة",
  "Choose your preferred language. Arabic switches the layout to right-to-left.":
    "اختر لغة التطبيق. عند اختيار العربية يتحول اتجاه الواجهة إلى اليمين لليسار.",
  English: "الإنجليزية",
  Arabic: "العربية",
  "Left-to-right layout": "اتجاه من اليسار إلى اليمين",
  "Right-to-left layout": "اتجاه من اليمين إلى اليسار",
  "Saving language...": "جارٍ حفظ اللغة...",
  "Language preference saved.": "تم حفظ تفضيل اللغة.",
  "Unable to save language.": "تعذر حفظ اللغة.",
  Overview: "نظرة عامة",
  "Total goals": "إجمالي الأهداف",
  "Total milestones": "إجمالي المراحل",
  "Total tasks": "إجمالي المهام",
  "Tracked time": "الوقت المسجل",
  "Today's time": "وقت اليوم",
  "Upcoming tasks": "المهام القادمة",
  "Upcoming milestones": "المراحل القادمة",
  "No upcoming tasks with a due date.": "لا توجد مهام قادمة بتاريخ استحقاق.",
  "No upcoming milestones.": "لا توجد مراحل قادمة.",
  "Task status": "حالة المهام",
  "No tasks yet. Add tasks to see their status breakdown.":
    "لا توجد مهام بعد. أضف مهامك لعرض توزيع الحالات.",
  "Go to Goals": "الذهاب إلى الأهداف",
  "Go to Tasks": "الذهاب إلى المهام",
  "View all": "عرض الكل",
  View: "عرض",
  Milestones: "المراحل",
  "No goals yet": "لا توجد أهداف بعد",
  "Set a direction for 2027 by creating your first goal, then add milestones and tasks to track progress.":
    "ابدأ بتحديد هدفك الأول لعام 2027، ثم أضف المراحل والمهام لمتابعة تقدمك.",
  "Create your first goal": "أنشئ هدفك الأول",
  "Create goal": "إنشاء هدف",
  "New goal": "هدف جديد",
  "Edit goal": "تعديل الهدف",
  "Goal title": "عنوان الهدف",
  Description: "الوصف",
  Status: "الحالة",
  "Target hours": "الساعات المستهدفة",
  "Target date": "تاريخ الهدف",
  "Start date": "تاريخ البدء",
  "Time progress": "تقدم الوقت",
  "Logged time": "الوقت المنجز",
  "Remaining time": "الوقت المتبقي",
  "No description": "لا يوجد وصف",
  Overdue: "متأخر",
  "Start a timer": "بدء المؤقت",
  "Start timer": "بدء المؤقت",
  "Stop timer": "إيقاف المؤقت",
  "Timer started.": "بدأ المؤقت.",
  "Timer stopped and time saved.": "تم إيقاف المؤقت وحفظ الوقت.",
  "Standard timer": "المؤقت العادي",
  "Pomodoro 25/5": "بومودورو 25/5",
  "Focus session": "جلسة تركيز",
  "Focus remaining": "المتبقي من التركيز",
  "Start focus": "بدء التركيز",
  "Stop focus": "إيقاف التركيز",
  "Pomodoro focus started.": "بدأ تركيز بومودورو.",
  "Focus complete. Take a 5 minute break.":
    "اكتمل التركيز. خذ استراحة 5 دقائق.",
  "Break": "استراحة",
  "Break ends in": "تنتهي الاستراحة خلال",
  "Skip break": "تخطي الاستراحة",
  "Break time is never recorded as productive time.":
    "وقت الاستراحة لا يُسجل أبداً كوقت منتج.",
  "Pomodoro sessions are saved once to the selected goal. Breaks are never counted.":
    "تُحفظ جلسات بومودورو مرة واحدة على الهدف المختار. لا تُحسب الاستراحات أبداً.",
  "Add manual entry": "إضافة وقت يدوياً",
  "Add manual time entry": "إضافة وقت يدوياً",
  "Time history": "سجل الوقت",
  "No time tracked yet": "لم يتم تسجيل أي وقت بعد",
  "Start the timer above or add a manual historical entry to begin tracking actual work.":
    "ابدأ المؤقت أو أضف وقتاً يدوياً لتسجيل العمل الذي أنجزته.",
  "Completed in view": "الوقت المنجز في العرض",
  "Active timer": "المؤقت النشط",
  "Total tracked in view": "إجمالي الوقت المسجل",
  "From date": "من تاريخ",
  "To date": "إلى تاريخ",
  "Add entry": "إضافة إدخال",
  "Save changes": "حفظ التغييرات",
  Cancel: "إلغاء",
  Save: "حفظ",
  Delete: "حذف",
  Edit: "تعديل",
  "Time entry updated.": "تم تحديث سجل الوقت.",
  "Manual time entry added.": "تمت إضافة الوقت اليدوي.",
  "Start date and time are required.": "تاريخ ووقت البداية مطلوبان.",
  "End date and time are required.": "تاريخ ووقت النهاية مطلوبان.",
  "Enter a valid end date and time.": "أدخل تاريخاً ووقتاً صالحين للنهاية.",
  "End time must be after start time.":
    "يجب أن يكون وقت النهاية بعد وقت البداية.",
  "Note must be 5000 characters or fewer.": "يجب ألا تتجاوز الملاحظة 5000 حرف.",
  Start: "البداية",
  End: "النهاية",
  Task: "المهمة",
  Note: "ملاحظة",
  "No task (unassigned)": "بدون مهمة (غير مرتبط)",
  "Optional note about what you worked on": "ملاحظة اختيارية حول ما عملت عليه",
  "Loading time entries...": "جارٍ تحميل سجلات الوقت...",
  "Unable to load time entries": "تعذر تحميل سجلات الوقت",
  "No entries match these filters": "لا توجد سجلات تطابق عوامل التصفية",
  "Clear filters": "مسح عوامل التصفية",
  "All tasks": "كل المهام",
  "Timer running": "المؤقت يعمل",
  "No timer running": "لا يوجد مؤقت يعمل",
  Running: "قيد التشغيل",
  "Delete time entry": "حذف سجل الوقت",
  "Delete entry": "حذف السجل",
  "This action cannot be undone.": "لا يمكن التراجع عن هذا الإجراء.",
  "Select goal": "اختر هدفاً",
  "Goal (required)": "الهدف (مطلوب)",
  "Task (optional)": "المهمة (اختيارية)",
  "Activity date": "تاريخ النشاط",
  Hours: "الساعات",
  Minutes: "الدقائق",
  "Description (optional)": "الوصف (اختياري)",
  "Save time": "حفظ الوقت",
  "Add Time": "إضافة وقت",
  "No goal": "بدون هدف",
  "No task": "بدون مهمة",
  Today: "اليوم",
  "Daily activity": "النشاط اليومي",
  "Productive time": "الوقت المنتج",
  "Time per goal": "الوقت لكل هدف",
  "Activities completed": "الأنشطة المنجزة",
  "No activity recorded for this day.": "لا يوجد نشاط مسجل في هذا اليوم.",
  "Sign in": "تسجيل الدخول",
  "Create account": "إنشاء حساب",
  "Email address": "البريد الإلكتروني",
  Password: "كلمة المرور",
  "Create your account": "إنشاء حسابك",
  "Welcome back": "مرحباً بعودتك",
  "Your goals, tasks and time in one place.":
    "أهدافك ومهامك ووقتك في مكان واحد.",
  "Get started": "ابدأ الآن",
  "Plan your year with clarity.": "خطط لسنتك بوضوح.",
  "A focused workspace for goals, tasks, schedules and real progress.":
    "مساحة منظمة للأهداف والمهام والمواعيد ومتابعة الإنجاز الفعلي.",
  "Goal progress": "تقدم الهدف",
  "Completed hours": "الساعات المنجزة",
  "Remaining hours": "الساعات المتبقية",
  Progress: "التقدم",
  "Not Started": "لم يبدأ",
  "In Progress": "قيد التنفيذ",
  Completed: "مكتمل",
  "On Hold": "معلّق",
  "To Do": "مطلوب",
  Cancelled: "ملغى",
  Low: "منخفضة",
  Medium: "متوسطة",
  High: "عالية",
  Urgent: "عاجلة",
  "Data backup": "نسخة احتياطية للبيانات",
  "Download backup JSON": "تنزيل نسخة JSON احتياطية",
  "Restore from file": "استعادة من ملف",
  "Choose backup JSON file": "اختر ملف النسخة الاحتياطية",
  "Restore backup?": "هل تريد استعادة النسخة الاحتياطية؟",
  "Restore backup": "استعادة النسخة الاحتياطية",
  "Restore backup file:": "استعادة الملف:",
  "Backup downloaded.": "تم تنزيل النسخة الاحتياطية.",
  "Backup restored:": "تمت استعادة النسخة الاحتياطية:",
  "records added,": "سجلات أُضيفت،",
  "records updated. Existing records were kept.":
    "سجلات حُدّثت. تم الاحتفاظ بالسجلات الموجودة.",
  "The selected file is not valid JSON.": "الملف المحدد ليس ملف JSON صالحاً.",
  "The selected file is not a supported 2027 Map backup.":
    "الملف المحدد ليس نسخة احتياطية مدعومة من خريطة 2027.",
  "Unable to read the selected file. Please try again.":
    "تعذرت قراءة الملف المحدد. حاول مجدداً.",
  "Download a JSON copy of your goals, tasks, milestones, time entries, schedules and settings. Restoring merges records and does not delete other existing records.":
    "نزّل نسخة JSON من أهدافك ومهامك ومراحلها وسجلات الوقت والمواعيد والإعدادات. الاستعادة تدمج السجلات ولا تحذف السجلات الأخرى.",
  "Restoring updates matching records, adds missing records and keeps records not present in the file. If validation fails, the transaction is rolled back.":
    "تحدّث الاستعادة السجلات المتطابقة وتضيف السجلات الناقصة وتحافظ على السجلات غير الموجودة في الملف. عند فشل التحقق يتم التراجع عن العملية كاملة.",
  "Records with matching IDs are updated and missing records are added.":
    "يتم تحديث السجلات ذات المعرّفات المتطابقة وإضافة السجلات الناقصة.",
  "Existing records not included in the backup are kept.":
    "يتم الاحتفاظ بالسجلات الموجودة التي لم تتضمنها النسخة الاحتياطية.",
  "Your theme and language preferences are restored.":
    "تتم استعادة إعدادات المظهر واللغة.",
  "A restore conflict or validation error rolls back the whole operation.":
    "أي تعارض أو خطأ في التحقق يؤدي إلى التراجع عن العملية كاملة.",
  "Review the actual time recorded for a selected day.":
    "راجع الوقت الفعلي المسجل لليوم المحدد.",
  "Loading daily activity...": "جارٍ تحميل النشاط اليومي...",
  "Unable to load daily activity": "تعذر تحميل النشاط اليومي",
  "Goal is required.": "الهدف مطلوب.",
  "Hours must be a whole number between 0 and 24.":
    "يجب أن تكون الساعات عدداً صحيحاً بين 0 و24.",
  "Minutes must be a whole number between 0 and 59.":
    "يجب أن تكون الدقائق عدداً صحيحاً بين 0 و59.",
  "Duration must be between 1 minute and 24 hours.":
    "يجب أن تكون المدة بين دقيقة واحدة و24 ساعة.",
  "Use the format YYYY-MM-DD.": "استخدم الصيغة YYYY-MM-DD.",
  "Description must be 5000 characters or fewer.":
    "يجب ألا يتجاوز الوصف 5000 حرف.",
  "Duration is saved immediately as actual tracked time.":
    "يتم حفظ المدة فوراً كوقت فعلي مسجل.",
  Goal: "الهدف",
  "Select a goal": "اختر هدفاً",
  "Active time included when it matches the filters":
    "يشمل الوقت النشط عند مطابقته لعوامل التصفية",
  "Tasks could not be loaded. You can still start an unassigned timer or add entries without a task.":
    "تعذر تحميل المهام. لا يزال بإمكانك تسجيل الوقت دون ربطه بمهمة.",
  Started: "بدأ في",
  "Unassigned time entry": "سجل وقت غير مرتبط",
  "Edit time entry": "تعديل سجل الوقت",
  "Fix the date range above to view history.":
    "صحح نطاق التاريخ أعلاه لعرض السجل.",

  "Could not save preference:": "تعذر حفظ التفضيل:",
  "Your previous preference was kept. Please try again.":
    "تم الإبقاء على الإعداد السابق. حاول مجدداً.",
  "Plan time blocks, track task and milestone due dates, and reschedule by dragging. All changes persist to the API.":
    "خطط لفتراتك الزمنية وتابع مواعيد المهام والمراحل، وأعد جدولتها بالسحب. تُحفظ جميع التغييرات عبر الخادم.",
  "Add schedule": "إضافة موعد",
  "Calendar legend and instructions": "دليل التقويم والتعليمات",
  "Schedule block": "موعد مجدول",
  "Task due date": "موعد استحقاق المهمة",
  "Urgent task": "مهمة عاجلة",
  "Completed or cancelled": "مكتمل أو ملغى",
  "Unable to load calendar events": "تعذر تحميل أحداث التقويم",
  "Loading calendar events...": "جارٍ تحميل أحداث التقويم...",
  Month: "شهر",
  Week: "أسبوع",
  Day: "يوم",
  List: "قائمة",
  "Event details": "تفاصيل الحدث",
  "Schedule block (planned time)": "موعد مجدول (وقت مخطط)",
  "Task due date (all-day)": "موعد استحقاق المهمة (طوال اليوم)",
  "Milestone due date (all-day)": "موعد المرحلة (طوال اليوم)",
  "Edit schedule": "تعديل الموعد",
  "Open in tasks": "فتح في المهام",
  "Open goal": "فتح الهدف",
  Schedule: "موعد",
  "Not completed": "غير مكتمل",
  Time: "الوقت",
  "Due date": "تاريخ الاستحقاق",
  "Linked task": "المهمة المرتبطة",
  None: "لا شيء",
  "Drag this all-day event to another day to update its due date.":
    "اسحب هذا الحدث إلى يوم آخر لتحديث تاريخ استحقاقه.",
  "Drag the block or its edge on the calendar to change its time.":
    "اسحب الموعد أو حافته في التقويم لتغيير وقته.",
  "Delete schedule": "حذف الموعد",
  "Schedule deleted.": "تم حذف الموعد.",
  "This event cannot be matched to a saved record.":
    "تعذر مطابقة هذا الحدث مع سجل محفوظ.",
  "Missing schedule start time.": "وقت بداية الموعد غير موجود.",
  "Schedule time updated.": "تم تحديث وقت الموعد.",
  "Missing task due date.": "تاريخ استحقاق المهمة غير موجود.",
  "Task due date updated.": "تم تحديث تاريخ استحقاق المهمة.",
  "Missing milestone due date.": "تاريخ المرحلة غير موجود.",
  "Milestone due date updated.": "تم تحديث تاريخ المرحلة.",
  "Select or click a time slot to add a schedule. Drag schedules, task due dates or milestones to reschedule; drag a schedule’s edge to resize it. Times use your local timezone; all-day due dates are date-only and never shift a day.":
    "اختر فترة زمنية أو اضغط عليها لإضافة موعد. اسحب المواعيد أو تواريخ استحقاق المهام أو المراحل لإعادة جدولتها، واسحب حافة الموعد لتغيير مدته. تستخدم الأوقات منطقتك الزمنية، أما تواريخ اليوم الكامل فلا تتغير باختلاف المنطقة الزمنية.",

  "To do": "للتنفيذ",
  "In progress": "قيد التنفيذ",
  Done: "منجز",
  "Not started": "لم يبدأ",
  "On hold": "معلّق",
  "Task completion rate": "نسبة إنجاز المهام",
  total: "الإجمالي",
  "Live summary of your productivity plan.": "ملخص مباشر لخطة إنتاجيتك.",
  "Refreshing...": "جارٍ التحديث...",
  Refresh: "تحديث",
  "No goals, tasks, milestones or time entries yet. Start by creating a goal or a task, and this dashboard will show your real progress.":
    "لا توجد أهداف أو مهام أو مراحل أو سجلات وقت بعد. ابدأ بإنشاء هدف أو مهمة وستعرض لوحة التحكم تقدمك الفعلي.",
  "No timer is currently running.": "لا يوجد مؤقت يعمل حالياً.",
  "No time has been tracked yet.": "لم يتم تسجيل أي وقت بعد.",

  "Time budget": "ميزانية الوقت",
  "time progress": "تقدم الوقت",
  "Exceeded target by": "تجاوزت الهدف بمقدار",
  "tracked so far": "مسجل حتى الآن",
  milestones: "مراحل",
  tasks: "مهام",
  "View details": "عرض التفاصيل",
  "Goal deleted.": "تم حذف الهدف.",
  "Set 2027 goals, break them into milestones and track actual time against optional hour targets.":
    "حدد أهداف 2027 وقسّمها إلى مراحل وتابع الوقت الفعلي مقابل عدد الساعات المستهدف.",
  "Add goal": "إضافة هدف",
  "Goal filters": "تصفية الأهداف",
  "Search goals": "البحث عن الأهداف",
  "Search goals...": "ابحث عن هدف...",
  "Filter by status": "تصفية حسب الحالة",
  "All statuses": "كل الحالات",
  "Filter by dates": "تصفية حسب التواريخ",
  "All dates": "كل التواريخ",
  "Active now": "نشطة حالياً",
  "No dates set": "دون تواريخ",
  of: "من",
  "Loading goals...": "جارٍ تحميل الأهداف...",
  "Unable to load goals": "تعذر تحميل الأهداف",
  "Create your first 2027 goal to start tracking milestones, linked tasks and time.":
    "أنشئ أول هدف لعام 2027 لبدء متابعة المراحل والمهام المرتبطة والوقت المنجز.",
  "No goals match your filters": "لا توجد أهداف تطابق عوامل التصفية",
  "Try a different search, status or date filter.":
    "جرّب البحث أو الحالة أو التاريخ بطريقة مختلفة.",
  "Its milestones will also be deleted. Linked tasks and tracked time entries are kept but become unlinked from this goal.":
    "سيتم حذف المراحل المرتبطة به أيضاً. ستبقى المهام وسجلات الوقت المرتبطة، لكن سيتم فصلها عن هذا الهدف.",
  "Start:": "البداية:",
  "Target:": "المستهدف:",
  "No time target set": "لم يتم تحديد ساعات مستهدفة",
  "Not set": "غير محدد",
  "Task updated.": "تم تحديث المهمة.",
  "Subtask created.": "تم إنشاء المهمة الفرعية.",
  "Task created.": "تم إنشاء المهمة.",
  "Title must be at least 2 characters.": "يجب ألا يقل العنوان عن حرفين.",
  "Title must be 200 characters or fewer.": "يجب ألا يتجاوز العنوان 200 حرف.",
  "Estimate must be a whole number of minutes (0 or more).":
    "يجب أن يكون التقدير عدداً صحيحاً من الدقائق (0 أو أكثر).",
  "Select a milestone belonging to the chosen goal.":
    "اختر مرحلة تابعة للهدف المحدد.",
  "Edit subtask": "تعديل المهمة الفرعية",
  "Edit task": "تعديل المهمة",
  "Add subtask to": "إضافة مهمة فرعية إلى",
  "Create task": "إنشاء مهمة",
  "This subtask is created under the selected parent task.":
    "سيتم إنشاء هذه المهمة الفرعية ضمن المهمة الرئيسية المختارة.",
  "Set the task details, schedule date, estimate and optional goal or milestone.":
    "أدخل تفاصيل المهمة وتاريخها والوقت التقديري والهدف أو المرحلة الاختيارية.",
  "Add subtask": "إضافة مهمة فرعية",
  "e.g. Draft project outline": "مثال: إعداد مخطط المشروع",
  "Optional details or next steps": "تفاصيل أو خطوات تالية اختيارية",
  Priority: "الأولوية",
  "Estimated minutes": "المدة التقديرية بالدقائق",
  "Optional whole number, e.g. 90": "عدد صحيح اختياري، مثال: 90",
  "e.g. 60": "مثال: 60",
  Milestone: "المرحلة",
  "Select a goal first to choose a milestone.":
    "اختر هدفاً أولاً لتتمكن من اختيار مرحلة.",
  "No milestone": "بدون مرحلة",
  "Parent task": "المهمة الرئيسية",
  "Leave as top-level task, or choose a parent to make this a subtask.":
    "اتركها مهمة رئيسية أو اختر مهمة رئيسية لتحويلها إلى مهمة فرعية.",
  "None (top-level task)": "لا شيء (مهمة رئيسية)",
  "Milestone updated.": "تم تحديث المرحلة.",
  "Milestone created.": "تم إنشاء المرحلة.",
  "Title must be 150 characters or fewer.": "يجب ألا يتجاوز العنوان 150 حرفاً.",
  "Milestones appear in order on the goal page and on the calendar when they have a due date.":
    "تظهر المراحل بالترتيب في صفحة الهدف وعلى التقويم عند تحديد تاريخ استحقاق.",
  "e.g. Finish core module": "مثال: إنهاء الوحدة الأساسية",
  "Optional details about this milestone": "تفاصيل اختيارية حول هذه المرحلة",
  "Optional. Used for the calendar and roadmap.":
    "اختياري. يُستخدم في التقويم وخارطة الطريق.",
  "Mark milestone as completed": "وضع علامة على المرحلة كمكتملة",
  Recurring: "متكرر",
  Due: "الاستحقاق",
  today: "اليوم",
  overdue: "متأخر",
  "No due date": "بلا تاريخ استحقاق",
  Estimate: "التقدير",
  estimate: "تقدير",
  "Goal and milestone": "الهدف والمرحلة",
  "subtasks done": "مهام فرعية مكتملة",
  Hide: "إخفاء",
  Show: "إظهار",
  "Change status for": "تغيير حالة",
  Move: "نقل",
  up: "للأعلى",
  down: "للأسفل",
  "Linked tasks": "المهام المرتبطة",
  "Target date passed": "تجاوز التاريخ المستهدف",
  "No description provided.": "لم تتم إضافة وصف.",
  "Back to goals": "العودة إلى الأهداف",
  "Unable to load goal": "تعذر تحميل الهدف",
  "Loading goal...": "جارٍ تحميل الهدف...",
  "Based on actual tracked time entries only":
    "يعتمد على سجلات الوقت الفعلية فقط",
  "Tracked time plus completed task credits (no double counting)":
    "الوقت الفعلي المسجّل مع أرصدة المهام المكتملة (دون احتساب مزدوج)",
  "Completed tasks": "المهام المكتملة",
  Target: "الهدف",
  Logged: "المنجز",
  "Exceeded by": "تجاوز الهدف بمقدار",
  Remaining: "المتبقي",
  "of target logged": "من الهدف تم إنجازه",
  "tracked so far. Edit this goal to add an optional target in hours.":
    "تم تسجيلها حتى الآن. عدّل الهدف لإضافة عدد ساعات اختياري.",
  "Ordered steps toward this goal. Use the arrow buttons to reorder; changes save immediately.":
    "خطوات مرتبة نحو هذا الهدف. استخدم الأسهم لإعادة الترتيب وسيتم حفظ التغييرات فوراً.",
  "Add milestone": "إضافة مرحلة",
  "No milestones yet": "لا توجد مراحل بعد",
  "Break this goal into ordered milestones to track key checkpoints.":
    "قسّم هذا الهدف إلى مراحل مرتبة لمتابعة المحطات الرئيسية.",
  "Mark as": "تحديد كـ",
  "not completed": "غير مكتمل",
  completed: "مكتمل",
  "No tasks are linked to this goal yet.":
    "لا توجد مهام مرتبطة بهذا الهدف بعد.",
  "Create a task for this goal": "إنشاء مهمة لهذا الهدف",
  "Delete milestone": "حذف المرحلة",
  "Milestone deleted. Linked tasks were kept.":
    "تم حذف المرحلة. تم الاحتفاظ بالمهام المرتبطة.",
  "Milestone order saved.": "تم حفظ ترتيب المراحل.",
  "Delete this goal?": "هل تريد حذف هذا الهدف؟",
  "Organize tasks and subtasks in Kanban or list view. Drag cards or use the move buttons and status controls to update progress.":
    "نظّم المهام والمهام الفرعية بعرض Kanban أو القائمة. اسحب البطاقات أو استخدم أزرار النقل والحالة لتحديث التقدم.",
  "Task view": "طريقة عرض المهام",
  Kanban: "كانبان",
  "Task filters": "تصفية المهام",
  "Search tasks and subtasks": "البحث في المهام والمهام الفرعية",
  "Search tasks and subtasks...": "ابحث في المهام والمهام الفرعية...",
  "All priorities": "كل الأولويات",
  "All goals": "كل الأهداف",
  "All milestones": "كل المراحل",
  "Any due date": "أي تاريخ استحقاق",
  "Due today": "مستحق اليوم",
  "Next 7 days": "الأيام السبعة القادمة",
  "Has due date": "له تاريخ استحقاق",
  Showing: "عرض",
  "top-level tasks": "مهام رئيسية",
  "No tasks here. Drop a task or change its status.":
    "لا توجد مهام هنا. اسحب مهمة إلى هذا القسم أو غيّر حالتها.",
  "No tasks in this status.": "لا توجد مهام بهذه الحالة.",
  Drag: "اسحب",
  "Task deleted.": "تم حذف المهمة.",
  "Task moved to": "تم نقل المهمة إلى",
  "Task order saved.": "تم حفظ ترتيب المهام.",
  "No tasks yet": "لا توجد مهام بعد",
  "Create your first task or break work into subtasks. Tasks can be linked to goals and milestones.":
    "أنشئ مهمتك الأولى أو قسّم العمل إلى مهام فرعية. يمكن ربط المهام بالأهداف والمراحل.",
  "No tasks match your filters": "لا توجد مهام تطابق عوامل التصفية",
  "Try adjusting the search, status, priority, goal, milestone or due date filters.":
    "جرّب تعديل البحث أو الحالة أو الأولوية أو الهدف أو المرحلة أو تاريخ الاستحقاق.",
  "Past due": "متأخر",
  "Delete subtask": "حذف المهمة الفرعية",
  "Delete task": "حذف المهمة",
  "This will also delete its": "سيؤدي هذا أيضاً إلى حذف",
  subtasks: "المهام الفرعية",
  "cascade delete": "حذف متسلسل",
  "Goal updated.": "تم تحديث الهدف.",
  "Goal created.": "تم إنشاء الهدف.",
  "Target date cannot be earlier than start date.":
    "لا يمكن أن يكون التاريخ المستهدف قبل تاريخ البدء.",
  "Enter a positive number of hours.": "أدخل عدداً موجباً من الساعات.",
  "Target must be at least 0.02 hours (1 minute).":
    "يجب ألا يقل الهدف عن 0.02 ساعة (دقيقة واحدة).",
  "Update the goal details, dates, status or optional time target.":
    "حدّث تفاصيل الهدف وتواريخه وحالته أو الوقت المستهدف الاختياري.",
  "Set a clear goal for 2027. Dates and target hours are optional.":
    "أنشئ هدفاً واضحاً لعام 2027. التواريخ والساعات المستهدفة اختيارية.",
  "e.g. Learn TypeScript deeply": "مثال: تعلّم TypeScript بعمق",
  "Why does this goal matter and what does success look like?":
    "لماذا يهمك هذا الهدف وما شكل النجاح بالنسبة لك؟",
  "Optional. Tracked task time reduces the remaining target.":
    "اختياري. الوقت المسجل للمهام يقلل الوقت المتبقي من الهدف.",
  "e.g. 400": "مثال: 400",
  "Switch language": "تبديل اللغة",
  "Landing navigation": "التنقل في الصفحة الرئيسية",
  Features: "المميزات",
  "Plan your year, one focused day at a time":
    "خطط لعامك، يوماً منظماً في كل مرة",
  "Own your": "اجعل عام",
  "A focused productivity planner that brings your goals, milestones, tasks, calendar and time tracking together — with a private workspace for every account.":
    "مخطط إنتاجية يجمع أهدافك ومراحلها ومهامك وتقويمك وتتبع وقتك، مع مساحة خاصة مستقلة لكل حساب.",
  "Create your free account": "أنشئ حسابك المجاني",
  "Sign in to your planner": "سجل الدخول إلى مخططك",
  "Goals, milestones and tasks in one place": "أهداف ومراحل ومهام في مكان واحد",
  "Calendar, schedules and time tracking together":
    "التقويم والمواعيد وتتبع الوقت في مكان واحد",
  "Private account with secure session handling":
    "حساب خاص مع إدارة آمنة للجلسات",
  "2027 Map logo": "شعار خريطة 2027",
  "2027 Map app icon": "أيقونة تطبيق خريطة 2027",
  "A calmer way to plan 2027": "طريقة أكثر هدوءاً لتنظيم عام 2027",
  "Everything you need to set direction, plan the work and see where your time actually goes.":
    "كل ما تحتاجه لتحديد اتجاهك وتنظيم عملك ومعرفة أين يذهب وقتك فعلياً.",
  "Goal progress from real tracked time":
    "تقدم الأهداف بناءً على الوقت الفعلي المسجل",
  "Schedules and deadlines on one calendar":
    "المواعيد والمواعيد النهائية في تقويم واحد",
  "One-tap timers and session history": "مؤقتات بلمسة واحدة وسجل الجلسات",
  "Private by default · Light and dark themes":
    "الخصوصية افتراضية · الوضع الفاتح والداكن",
  "Everything in one planner": "كل شيء في مخطط واحد",
  "From yearly vision to daily focus": "من رؤية سنوية إلى تركيز يومي",
  "Keep the big picture and the next action in the same place. Progress stays connected from goals all the way down to tracked minutes.":
    "احتفظ بالرؤية الكبيرة والخطوة التالية في مكان واحد. يبقى التقدم مترابطاً من الأهداف حتى دقائق العمل المسجلة.",
  "Take your 2027 Map with you": "اصطحب خريطة 2027 معك",
  "The native mobile app uses the same secure API as the website, so your goals, tasks, calendar and tracked time stay in sync wherever you plan.":
    "يستخدم تطبيق الهاتف الأصلي واجهة API الآمنة نفسها للموقع، لتبقى أهدافك ومهامك وتقويمك ووقتك المسجل متزامنة أينما خططت.",
  "Ready to plan your 2027?": "هل أنت مستعد لتنظيم عام 2027؟",
  "Create an account in seconds and start turning your goals into focused, trackable progress.":
    "أنشئ حساباً خلال ثوانٍ وابدأ بتحويل أهدافك إلى تقدم واضح قابل للمتابعة.",
  "Focused planning for 2027. Your data belongs to you.":
    "تخطيط مركز لعام 2027. بياناتك ملكك.",
  "Sign in to access your goals, tasks, calendar and tracked time.":
    "سجل الدخول للوصول إلى أهدافك ومهامك وتقويمك ووقتك المسجل.",
  Email: "البريد الإلكتروني",
  "Email is required": "البريد الإلكتروني مطلوب",
  "Enter a valid email address": "أدخل بريداً إلكترونياً صحيحاً",
  "you@example.com": "you@example.com",
  "Password is required": "كلمة المرور مطلوبة",
  "Enter your password": "أدخل كلمة المرور",
  "Hide password": "إخفاء كلمة المرور",
  "Show password": "إظهار كلمة المرور",
  "Signing in...": "جارٍ تسجيل الدخول...",
  "New to 2027 Map?": "هل هذه أول مرة تستخدم خريطة 2027؟",
  "Create an account": "إنشاء حساب",
  "Back to home": "العودة إلى الصفحة الرئيسية",
  "Start planning 2027 with your own private, synced workspace.":
    "ابدأ تخطيط عام 2027 ضمن مساحة خاصة ومتزامنة بك.",
  "Password must be at least 8 characters long":
    "يجب ألا تقل كلمة المرور عن 8 أحرف",
  "Password must be at most 128 characters long":
    "يجب ألا تتجاوز كلمة المرور 128 حرفاً",
  "Please confirm your password": "يرجى تأكيد كلمة المرور",
  "Passwords do not match": "كلمتا المرور غير متطابقتين",
  "Use at least 8 characters.": "استخدم 8 أحرف على الأقل.",
  "Create a password": "أنشئ كلمة مرور",
  "Confirm password": "تأكيد كلمة المرور",
  "Repeat your password": "أعد إدخال كلمة المرور",
  "Hide confirmed password": "إخفاء كلمة المرور المؤكدة",
  "Show confirmed password": "إظهار كلمة المرور المؤكدة",
  "Creating account...": "جارٍ إنشاء الحساب...",
  "Already have an account?": "هل لديك حساب بالفعل؟",
  Android: "أندرويد",
  "iPhone & iPad": "آيفون وآيباد",
  "Download Android APK": "تنزيل ملف Android APK",
  "Download Windows (.exe)": "تنزيل نسخة ويندوز (.exe)",
  "Apps & downloads": "التطبيقات والتنزيلات",
  "Install the latest 2027 Map on Android or Windows.":
    "ثبّت أحدث نسخة من خريطة 2027 على أندرويد أو ويندوز.",
  "Same account, backend and PostgreSQL data across web, mobile and desktop.":
    "نفس الحساب والخادم وقاعدة بيانات PostgreSQL عبر الويب والموبايل وسطح المكتب.",
  "Install the 2027 Map directly on your Android device.":
    "ثبّت خريطة 2027 مباشرة على جهاز Android.",
  "View on the App Store": "عرض في App Store",
  "Download 2027 Map for iPhone and iPad.":
    "نزّل خريطة 2027 لأجهزة iPhone وiPad.",
  "A chronological timeline of actual goal start dates, target dates and milestone due dates. Items without dates are listed separately without inventing dates.":
    "خط زمني مرتب حسب تواريخ بدء الأهداف وتواريخها المستهدفة ومواعيد المراحل. تُعرض العناصر التي لا تملك تواريخ بشكل منفصل دون افتراض تواريخ.",
  "Loading roadmap...": "جارٍ تحميل خارطة الطريق...",
  "Unable to load roadmap": "تعذر تحميل خارطة الطريق",
  "Loading milestones...": "جارٍ تحميل المراحل...",
  "No roadmap items yet": "لا توجد عناصر في خارطة الطريق بعد",
  "Create goals with start or target dates, or add due dates to milestones, and they will appear here chronologically.":
    "أنشئ أهدافاً بتواريخ بدء أو تواريخ مستهدفة، أو أضف مواعيد للمراحل لتظهر هنا بترتيب زمني.",
  "Roadmap filters": "تصفية خارطة الطريق",
  "Item type": "نوع العنصر",
  "Goals and milestones": "الأهداف والمراحل",
  "Goal dates only": "تواريخ الأهداف فقط",
  "Milestones only": "المراحل فقط",
  "Goal status": "حالة الهدف",
  items: "عناصر",
  shown: "معروضة",
  "No roadmap items match your filters":
    "لا توجد عناصر في خارطة الطريق تطابق عوامل التصفية",
  "Try another goal status or item type, or clear the filters to see the full timeline.":
    "جرّب حالة هدف أو نوع عنصر آخر، أو امسح عوامل التصفية لعرض الخط الزمني كاملاً.",
  "Milestone in goal": "مرحلة ضمن الهدف",
  "Goal start date": "تاريخ بدء الهدف",
  "Goal target date": "التاريخ المستهدف للهدف",
  "Open goal details": "فتح تفاصيل الهدف",
  "No dated roadmap items": "لا توجد عناصر مؤرخة في خارطة الطريق",
  "None of the visible goals or milestones have an actual start, target or due date. Undated items are shown below without invented dates.":
    "لا تملك الأهداف أو المراحل الظاهرة تاريخ بدء أو تاريخاً مستهدفاً أو موعد استحقاق فعلياً. تُعرض العناصر غير المؤرخة أدناه دون اختلاق تواريخ.",
  "Undated items": "عناصر دون تاريخ",
  "These records have no actual date set. Add dates on the goal details page to place them on the timeline.":
    "لا تملك هذه السجلات تاريخاً محدداً. أضف التواريخ من صفحة تفاصيل الهدف لإظهارها على الخط الزمني.",
  "No start or target date": "لا يوجد تاريخ بدء أو تاريخ مستهدف",
  "Goal:": "الهدف:",
  "Recurring template updated. Existing occurrences were not changed.":
    "تم تحديث قالب التكرار. لم يتم تغيير التكرارات الموجودة.",
  "Recurring template created.": "تم إنشاء قالب التكرار.",
  "Interval must be a whole number from 1 to 365.":
    "يجب أن يكون الفاصل الزمني عدداً صحيحاً من 1 إلى 365.",
  "End date is required.": "تاريخ النهاية مطلوب.",
  "Select valid weekdays between Sunday and Saturday.":
    "اختر أيام أسبوع صحيحة من الأحد إلى السبت.",
  "Changes apply to future generations only. Existing generated occurrences are never rewritten automatically.":
    "تُطبّق التغييرات على التكرارات المستقبلية فقط. لا يُعاد تعديل التكرارات التي تم إنشاؤها سابقاً تلقائياً.",
  "Define a repeating pattern, then generate occurrences into a chosen date range. Each occurrence becomes a normal, independent task.":
    "حدد نمط تكرار، ثم أنشئ المهام المتكررة ضمن نطاق تاريخ تختاره. يصبح كل تكرار مهمة مستقلة عادية.",
  "Create template": "إنشاء قالب",
  "e.g. Weekly planning review": "مثال: مراجعة التخطيط الأسبوعية",
  "Optional details copied to each generated occurrence":
    "تفاصيل اختيارية تُنسخ إلى كل تكرار يتم إنشاؤه",
  Frequency: "التكرار",
  "Every N days": "كل N أيام",
  "Every N weeks": "كل N أسابيع",
  "Every N months": "كل N أشهر",
  "End date": "تاريخ النهاية",
  Weekdays: "أيام الأسبوع",
  "Weeks are anchored on Sunday. Leave every day unselected to repeat on the weekday of the start date.":
    "تبدأ الأسابيع من يوم الأحد. اترك الأيام دون تحديد للتكرار في يوم الأسبوع الموافق لتاريخ البدء.",
  "Monthly occurrences repeat on the start date’s day of month. For day 29, 30 or 31 in shorter months, the last valid day of that month is used.":
    "تتكرر المهام الشهرية في يوم الشهر المحدد بتاريخ البدء. إذا كان اليوم 29 أو 30 أو 31 في شهر أقصر، فسيُستخدم آخر يوم صالح في ذلك الشهر.",
  Daily: "يومي",
  Weekly: "أسبوعي",
  Monthly: "شهري",
  Every: "كل",
  day: "يوم",
  days: "أيام",
  week: "أسبوع",
  weeks: "أسابيع",
  month: "شهر",
  months: "أشهر",
  on: "في",
  "on day": "في اليوم",
  "or the last day of shorter months": "أو آخر يوم في الأشهر الأقصر",
  occurrences: "تكرارات",
  Pattern: "النمط",
  "Date range": "النطاق الزمني",
  "Selected weekdays": "أيام الأسبوع المحددة",
  "Uses the weekday of the start date":
    "يستخدم يوم الأسبوع الموافق لتاريخ البدء",
  "Generate occurrences": "إنشاء التكرارات",
  "View occurrences": "عرض التكرارات",
  Pause: "إيقاف مؤقت",
  Activate: "تفعيل",
  "Paused templates cannot generate new occurrences. Existing occurrences are kept.":
    "لا يمكن للقوالب المتوقفة مؤقتاً إنشاء تكرارات جديدة. يتم الاحتفاظ بالتكرارات الموجودة.",
  "Create repeating task templates, pause or resume them, and generate independent task occurrences for any date range. Re-running generation never duplicates existing dates.":
    "أنشئ قوالب مهام متكررة، وأوقفها مؤقتاً أو أعد تفعيلها، وأنشئ مهام مستقلة ضمن أي نطاق زمني. إعادة الإنشاء لا تكرر التواريخ الموجودة.",
  "Add template": "إضافة قالب",
  "Loading recurring templates...": "جارٍ تحميل قوالب التكرار...",
  "Unable to load recurring templates": "تعذر تحميل قوالب التكرار",
  "No recurring templates yet": "لا توجد قوالب تكرار بعد",
  "Create a daily, weekly or monthly template, then generate occurrences into a date range. Each occurrence becomes an independent task.":
    "أنشئ قالباً يومياً أو أسبوعياً أو شهرياً، ثم أنشئ التكرارات ضمن نطاق زمني. يصبح كل تكرار مهمة مستقلة.",
  templates: "قوالب",
  "Template paused. Generation is disabled until reactivated.":
    "تم إيقاف القالب مؤقتاً. لن يتم إنشاء تكرارات جديدة حتى إعادة تفعيله.",
  "Template activated.": "تم تفعيل القالب.",
  "Template deleted. Existing generated tasks were kept.":
    "تم حذف القالب مع الاحتفاظ بالمهام التي تم إنشاؤها سابقاً.",
  "Delete recurring template": "حذف قالب التكرار",
  "Its generated tasks will be kept as independent tasks, but will no longer be linked to this template. This action cannot be undone.":
    "ستبقى المهام التي تم إنشاؤها كمهام مستقلة، لكنها لن تعود مرتبطة بهذا القالب. لا يمكن التراجع عن هذا الإجراء.",
  "Delete template": "حذف القالب",
  "No recurring template selected.": "لم يتم اختيار قالب تكرار.",
  Generated: "تم إنشاء",
  "No new occurrences were created.": "لم يتم إنشاء تكرارات جديدة.",
  "End date must be on or after the start date.":
    "يجب أن يكون تاريخ النهاية في يوم البدء أو بعده.",
  "Generate a maximum of 366 days per request.":
    "يمكن إنشاء تكرارات لمدة أقصاها 366 يوماً في كل طلب.",
  "Create task occurrences for": "إنشاء مهام متكررة لـ",
  "in a date range.": "ضمن نطاق زمني.",
  "Generate again": "إنشاء مجدداً",
  "Template range": "نطاق القالب",
  "Inclusive; max 366 days per request": "شامل؛ بحد أقصى 366 يوماً لكل طلب",
  "Re-running generation is safe: dates that already have an occurrence for this template are skipped. Generated tasks are independent, so editing or completing one never changes the template or its siblings.":
    "يمكن إعادة الإنشاء بأمان: يتم تخطي التواريخ التي لديها تكرار لهذا القالب بالفعل. المهام الناتجة مستقلة، لذا فإن تعديل إحداها أو إكمالها لا يغير القالب أو المهام الأخرى.",
  Requested: "مطلوب",
  Created: "تم إنشاؤه",
  "Skipped (already existed)": "تم تخطيه (موجود مسبقاً)",
  "Occurrence updated. The template and other occurrences are unchanged.":
    "تم تحديث المهمة المتكررة. لم يتغير القالب أو التكرارات الأخرى.",
  Occurrences: "التكرارات",
  "Each occurrence is a normal task. Completing or editing one never changes the template or its siblings.":
    "كل تكرار هو مهمة عادية. إكماله أو تعديله لا يغير القالب أو المهام الأخرى.",
  "Open Tasks": "فتح المهام",
  "Loading occurrences...": "جارٍ تحميل التكرارات...",
  "Unable to load occurrences": "تعذر تحميل التكرارات",
  "No occurrences generated yet": "لم يتم إنشاء أي تكرارات بعد",
  "Use Generate occurrences to create tasks for this template in a date range.":
    "استخدم خيار إنشاء التكرارات لإنشاء مهام لهذا القالب ضمن نطاق زمني.",
  Occurrence: "تكرار",
  "No occurrence date": "لا يوجد تاريخ للتكرار",
  Reopen: "إعادة الفتح",
  "Mark done": "تحديد كمكتمل",
  Sunday: "الأحد",
  Monday: "الاثنين",
  Tuesday: "الثلاثاء",
  Wednesday: "الأربعاء",
  Thursday: "الخميس",
  Friday: "الجمعة",
  Saturday: "السبت",
  Sun: "أحد",
  Mon: "اثنين",
  Tue: "ثلاثاء",
  Wed: "أربعاء",
  Thu: "خميس",
  Fri: "جمعة",
  Sat: "سبت",
  "Schedules are planned time blocks. They appear on the calendar and are never counted as actual tracked time.":
    "المواعيد هي فترات زمنية مخططة تظهر في التقويم ولا تُحتسب ضمن الوقت الفعلي المنجز.",
  "e.g. Deep work: project refactor": "مثال: عمل مركّز على إعادة هيكلة المشروع",
  "Optional details or goal for this time block":
    "تفاصيل أو هدف اختياري لهذه الفترة الزمنية",
  "Local time": "التوقيت المحلي",
  "Local time; must be after start":
    "التوقيت المحلي؛ يجب أن يكون بعد وقت البداية",
  "No linked task": "لا توجد مهمة مرتبطة",
  "Schedule updated.": "تم تحديث الموعد.",
  "Schedule created.": "تم إنشاء الموعد.",
  "Edit schedule block": "تعديل الموعد",
  "Add schedule block": "إضافة موعد",
  Paused: "متوقف مؤقتاً",
  "No end date": "بلا تاريخ نهاية",
  active: "نشط",
  "Start date is required.": "تاريخ البدء مطلوب.",
  Title: "العنوان",
  Interval: "الفاصل الزمني",
  Optional: "اختياري",
  Close: "إغلاق",
  "Time entry deleted.": "تم حذف سجل الوقت.",
  "From date must be on or before To date.":
    "يجب أن يكون تاريخ البداية قبل تاريخ النهاية أو مطابقاً له.",
  "Start a live timer or record manual work. Actual tracked time feeds the dashboard and goal totals; scheduled calendar blocks are never counted here.":
    "شغّل مؤقتاً مباشراً أو سجّل وقت العمل يدوياً. يُستخدم الوقت الفعلي في لوحة التحكم وإجماليات الأهداف، ولا تُحتسب فترات التقويم المخططة.",
  "Only one timer can run at a time. Elapsed time is calculated from the saved start time and updates live.":
    "يمكن تشغيل مؤقت واحد فقط في كل مرة. يُحسب الوقت المنقضي من وقت البدء المحفوظ ويتحدث مباشرة.",
  "Time totals": "إجماليات الوقت",
  "History filters": "عوامل تصفية السجل",
  "Filter history by task": "تصفية السجل حسب المهمة",
  "Try choosing another task or clearing the date filters.":
    "جرّب اختيار مهمة أخرى أو مسح عوامل تصفية التاريخ.",
  "Tasks linked directly to this goal or through its milestones.":
    "المهام المرتبطة بهذا الهدف مباشرة أو عبر مراحله.",
  "Delete goal": "حذف الهدف",
  logged: "منجز",
  remaining: "متبقٍ",
  "Filter by priority": "تصفية حسب الأولوية",
  "Filter by goal": "تصفية حسب الهدف",
  "Filter by milestone": "تصفية حسب المرحلة",
  "Filter by due date": "تصفية حسب تاريخ الاستحقاق",
  "Loading tasks...": "جارٍ تحميل المهام...",
  "Unable to load tasks": "تعذر تحميل المهام",
  complete: "مكتمل",
  "View goals": "عرض الأهداف",
  "Time tracking": "تتبع الوقت",
  Open: "فتح",
  "Total tracked": "إجمالي الوقت المسجل",
  "Loading dashboard...": "جارٍ تحميل لوحة التحكم...",
  "Unable to load dashboard": "تعذر تحميل لوحة التحكم",
  "Your planner is ready": "مخططك جاهز",
  "and restored from": "وتتم استعادتها من",
  "on load.": "عند التحميل.",
  "changing to other years is intentionally not exposed.":
    "لا يتوفر تغيير السنة إلى سنوات أخرى في هذا المخطط.",
  "Mobile app": "تطبيق الموبايل",
  Planned: "مخطط",
  "Goal start": "بداية الهدف",
  "Goal target": "الهدف المستهدف",
  // Navigation & Tasks period views
  "Daily Tasks": "المهام اليومية",
  "Weekly Tasks": "المهام الأسبوعية",
  "Monthly Tasks": "المهام الشهرية",
  "Period navigation": "التنقل بين الفترات",
  "Previous period": "الفترة السابقة",
  "Next period": "الفترة التالية",
  "Select date": "اختر تاريخاً",
  Board: "لوحة",
  "Filter by completion": "تصفية حسب الإنجاز",
  "No tasks scheduled for this period": "لا توجد مهام مجدولة لهذه الفترة",
  "Create a task for this date range or manage recurring templates to generate occurrences.":
    "أنشئ مهمة لهذا النطاق الزمني أو أدِر قوالب المهام المتكررة لإنشاء التكرارات.",
  "Try adjusting the search, status, priority, goal or milestone filters.":
    "جرّب تعديل البحث أو الحالة أو الأولوية أو الهدف أو المرحلة.",
  "No tasks here. Drop a task or toggle completion.":
    "لا توجد مهام هنا. اسحب مهمة أو غيّر حالة إنجازها.",
  "Task marked as completed.": "تم تحديد المهمة كمكتملة.",
  "Task marked as not completed.": "تم تحديد المهمة كغير مكتملة.",
  Mark: "تحديد",
  "Focus on tasks due today or any selected day. Toggle completion, manage subtasks, and access recurring tasks or calendar.":
    "ركّز على المهام المستحقة اليوم أو في أي يوم تختاره. حدّد الإنجاز وأدِر المهام الفرعية وانتقل للمهام المتكررة أو التقويم.",
  "Plan and complete tasks across the selected week using consistent backend date filtering.":
    "خطط لمهام الأسبوع المحدد وأنجزها باستخدام تصفية تواريخ موحدة من الخادم.",
  "Review and manage all tasks across the selected month with consistent completion tracking.":
    "راجع وأدِر جميع المهام خلال الشهر المحدد مع تتبع موحد لحالة الإنجاز.",
  "Add task": "إضافة مهمة",
  // Goals periods & detail
  Period: "الفترة",
  "All periods": "كل الفترات",
  "Filter by period": "تصفية حسب الفترة",
  "Six-month": "ستة أشهر",
  Yearly: "سنوي",
  Custom: "مخصص",
  milestone: "مرحلة",
  task: "مهمة",
  "Milestone:": "المرحلة:",
  // Roadmap
  "Roadmap view": "عرض خارطة الطريق",
  "Goals overview": "ملخص الأهداف",
  Timeline: "الخط الزمني",
  "Roadmap summary": "ملخص خارطة الطريق",
  "Completed milestones": "المراحل المكتملة",
  "Overdue milestones": "المراحل المتأخرة",
  "Milestone status": "حالة المرحلة",
  Upcoming: "قادم",
  "tasks completed": "مهام مكتملة",
  "Try changing the goal status or milestone filter.":
    "جرّب تغيير حالة الهدف أو تصفية المراحل.",
  "Add start, target, or milestone due dates to view the chronological timeline.":
    "أضف تواريخ البدء أو الهدف أو استحقاق المراحل لعرض الخط الزمني.",
  "Create goals with dates, milestones, and linked tasks to build your live 2027 roadmap.":
    "أنشئ أهدافاً بتواريخ ومراحل ومهام مرتبطة لبناء خارطة طريق 2027 المباشرة.",
  "Live overview of goals, milestones, linked tasks, dates, progress, and tracked vs remaining hours.":
    "نظرة مباشرة على الأهداف والمراحل والمهام المرتبطة والتواريخ والتقدم والساعات المنجزة والمتبقية.",
  // Time tracking & Hourglass integration slot
  "Manual adjustment": "تعديل يدوي",
  Timer: "مؤقت",
  Pomodoro: "بومودورو",
  "All sources": "كل المصادر",
  "Filter history by source": "تصفية السجل حسب المصدر",
  "Timer mode": "وضع المؤقت",
  Countdown: "عد تنازلي",
  "Elapsed timer": "مؤقت تصاعدي",
  "Duration (minutes)": "المدة (بالدقائق)",
  "25 min focus followed by a 5 min local-only break. Focus sessions are saved once; breaks are never counted.":
    "25 دقيقة تركيز تليها 5 دقائق استراحة محلية فقط. تُحفظ جلسات التركيز مرة واحدة ولا تُحسب الاستراحات أبداً.",
  "Start a countdown, Pomodoro (25/5), or elapsed timer, or record manual adjustments. Break sessions never count as focused work.":
    "ابدأ مؤقت عد تنازلي أو بومودورو (25/5) أو مؤقتاً تصاعدياً، أو أضف تعديلات يدوية. لا تُحتسب جلسات الاستراحة ضمن العمل المركز.",
  "Only one timer can run at a time. Pause freezes progress, resume continues, and reset restores the starting state.":
    "يمكن تشغيل مؤقت واحد فقط في كل مرة. الإيقاف المؤقت يجمّد التقدم، والاستئناف يتابع، وإعادة الضبط تعيد الحالة الأصلية.",
  "Enter a countdown duration between 1 and 240 minutes.":
    "أدخل مدة عد تنازلي بين 1 و240 دقيقة.",
  "Countdown running": "العد التنازلي يعمل",
  "Countdown complete and time saved.": "اكتمل العد التنازلي وتم حفظ الوقت.",
  Resume: "استئناف",
  Reset: "إعادة ضبط",
  "Timer reset.": "تمت إعادة ضبط المؤقت.",
  "Stop & save": "إيقاف وحفظ",
  "Stop & save focus": "إيقاف وحفظ التركيز",
  "Break paused": "الاستراحة متوقفة مؤقتاً",
  "Break complete.": "اكتملت الاستراحة.",
  Ready: "جاهز",
  "5 min break": "استراحة 5 دقائق",
  "25 min focus": "تركيز 25 دقيقة",
  countdown: "عد تنازلي",
  "Session progress": "تقدم الجلسة",
  elapsed: "منقضٍ",
  "Hourglass animation slot connected to live timer state. Waiting for the supplied animation source files.":
    "موضع الساعة الرملية متصل بحالة المؤقت الفعلية. بانتظار ملفات الرسوم المتحركة المرفقة.",
  "completed entry": "سجل مكتمل",
  "completed entries": "سجلات مكتملة",
  "Unassigned task": "مهمة غير محددة",
  "Unassigned entry": "سجل غير مرتبط",
  entries: "سجلات",
  "Start the timer above or add a manual adjustment to begin tracking actual work.":
    "ابدأ المؤقت أعلاه أو أضف تعديلاً يدوياً لبدء تتبع العمل الفعلي.",
  "Try choosing another task, source, or clearing the date filters.":
    "جرّب اختيار مهمة أو مصدر آخر أو مسح عوامل تصفية التاريخ.",
  "Delete this time entry": "حذف سجل الوقت هذا",
  "Goal and daily totals will be recalculated automatically. This action cannot be undone.":
    "سيتم إعادة حساب إجماليات الهدف واليوم تلقائياً. لا يمكن التراجع عن هذا الإجراء.",
  // Settings & Dashboard
  "Open Dashboard": "فتح لوحة التحكم",
  "View your overview summary of goals, tasks, tracked time and upcoming milestones.":
    "اعرض ملخصاً شاملاً لأهدافك ومهامك ووقتك المسجل ومراحلك القادمة.",
  "Back to Settings": "العودة إلى الإعدادات",
  "Settings sections": "أقسام الإعدادات",
  "Linked tasks are kept and stay linked to this goal, but they will no longer be linked to this milestone.":
    "يتم الاحتفاظ بالمهام المرتبطة وتبقى مرتبطة بهذا الهدف، لكنها لن تكون مرتبطة بهذه المرحلة بعد الآن.",
  // Windows desktop release
  "Desktop app": "تطبيق سطح المكتب",
  "Windows desktop app": "تطبيق سطح المكتب لنظام Windows",
  "Download for Windows": "تنزيل لنظام Windows",
  "Download portable ZIP": "تنزيل النسخة المحمولة ZIP",
  "Version": "الإصدار",
  "Windows installer": "مثبّت Windows",
  "Portable ZIP": "نسخة ZIP محمولة",
  "Installer": "المثبّت",
  "Plan on your Windows desktop": "خطط على سطح مكتب Windows",
  "2027 Map for Windows": "تطبيق 2027 Map لنظام Windows",
  "Native Windows app connected to the same account, backend and PostgreSQL data as the website and mobile app.":
    "تطبيق Windows أصلي متصل بنفس الحساب والخادم وبيانات PostgreSQL المستخدمة في الموقع وتطبيق الهاتف.",
  "Download the Windows installer for the full desktop experience, or use the portable ZIP without installation.":
    "نزّل مثبّت Windows للحصول على تجربة سطح المكتب الكاملة، أو استخدم نسخة ZIP المحمولة دون تثبيت.",
  "Includes desktop and Start menu shortcuts plus an uninstaller.":
    "يتضمن اختصارات على سطح المكتب وفي قائمة ابدأ بالإضافة إلى أداة إزالة التثبيت.",
  "Unzip and run 2027Map.exe without installing.":
    "فك ضغط الملف وشغّل 2027Map.exe دون تثبيت.",
  "Direct link to the public GitHub Release installer.":
    "رابط مباشر لمثبّت الإصدار العام على GitHub.",
  "Same account, backend and PostgreSQL data as the website and mobile app.":
    "نفس الحساب والخادم وبيانات PostgreSQL المستخدمة في الموقع وتطبيق الهاتف.",
  "Windows 10/11 (64-bit)": "Windows 10/11 (64 بت)",
  "View release notes on GitHub": "عرض ملاحظات الإصدار على GitHub",
  "Windows may show a SmartScreen prompt because the installer is not code-signed; choose More info → Run anyway.":
    "قد يعرض Windows تنبيهاً من SmartScreen لأن المثبّت غير موقّع رقمياً؛ اختر مزيد من المعلومات ← التشغيل على أي حال.",
};

interface I18nContextValue {
  language: Language;
  isRTL: boolean;
  t: (value: string) => string;
  setLanguage: (language: Language) => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

const LANGUAGE_KEY = "2027.language";
const PENDING_LANGUAGE_KEY = "2027.pending-language";
const languageListeners = new Set<() => void>();

function notifyLanguageChange() {
  languageListeners.forEach((listener) => listener());
}

function subscribeLanguage(listener: () => void) {
  languageListeners.add(listener);
  window.addEventListener("storage", listener);

  return () => {
    languageListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function getStoredLanguage(): Language {
  const stored = window.localStorage.getItem(LANGUAGE_KEY);
  return stored === "ar" || stored === "en" ? stored : "en";
}

function setStoredLanguage(value: Language) {
  if (window.localStorage.getItem(LANGUAGE_KEY) === value) return;
  window.localStorage.setItem(LANGUAGE_KEY, value);
  notifyLanguageChange();
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const queryClient = useQueryClient();
  const language = useSyncExternalStore(subscribeLanguage, getStoredLanguage);

  const settingsQuery = useQuery({
    queryKey: queryKeys.settings,
    queryFn: getSettings,
    enabled: status === "authenticated",
    staleTime: 60_000,
  });

  useEffect(() => {
    const savedLanguage = settingsQuery.data?.language;
    if (savedLanguage !== "ar" && savedLanguage !== "en") return;

    const pendingLanguage = window.localStorage.getItem(PENDING_LANGUAGE_KEY);
    if (pendingLanguage === "ar" || pendingLanguage === "en") {
      window.localStorage.removeItem(PENDING_LANGUAGE_KEY);
      let cancelled = false;
      void updateSettings({ language: pendingLanguage })
        .then((savedSettings) => {
          if (cancelled) return;
          setStoredLanguage(savedSettings.language);
          queryClient.setQueryData(queryKeys.settings, savedSettings);
        })
        .catch(() => {
          if (cancelled) return;
          setStoredLanguage(savedLanguage);
        });
      return () => {
        cancelled = true;
      };
    }

    setStoredLanguage(savedLanguage);
  }, [settingsQuery.data?.language, user?.id, queryClient]);

  useEffect(() => {
    const direction = language === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = language;
    document.documentElement.dir = direction;
    document.body.dir = direction;
  }, [language]);

  const t = useCallback(
    (value: string) => (language === "ar" ? (AR[value] ?? value) : value),
    [language],
  );
  const setLanguage = useCallback(
    (value: Language) => {
      setStoredLanguage(value);
      if (status !== "authenticated") {
        window.localStorage.setItem(PENDING_LANGUAGE_KEY, value);
      }
    },
    [status],
  );

  const value = useMemo(
    () => ({ language, isRTL: language === "ar", t, setLanguage }),
    [language, t, setLanguage],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

// This hook intentionally lives beside the provider it belongs to.
// eslint-disable-next-line react-refresh/only-export-components
export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) throw new Error("useI18n must be used inside I18nProvider");
  return context;
}

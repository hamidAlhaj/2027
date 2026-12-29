import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";

import { useAuth } from "../auth/AuthContext";
import { getSettings } from "../../services/api/settings";
import { queryKeys } from "../../services/api/queryKeys";
import type { Language } from "../../types/api";

const AR: Record<string, string> = {
  Dashboard: "لوحة التحكم",
  Goals: "الأهداف",
  Tasks: "المهام",
  Calendar: "التقويم",
  "Time Tracking": "تتبع الوقت",
  "Recurring Tasks": "المهام المتكررة",
  Roadmap: "خارطة الطريق",
  Settings: "الإعدادات",
  "Personal Planner": "المخطط الشخصي",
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
  "Preferences are stored in PostgreSQL through the Settings API and applied across the whole application.": "تُحفظ التفضيلات في قاعدة البيانات وتُطبّق على كامل التطبيق.",
  "Choose a theme. Selecting one saves it immediately and applies it across every page and dialog.": "اختر المظهر المناسب. يتم حفظ اختيارك وتطبيقه مباشرة على جميع الصفحات والنوافذ.",
  "Saving theme...": "جارٍ حفظ المظهر...",
  "Bright surfaces with deep green accents.": "ألوان فاتحة مع لمسات خضراء داكنة.",
  "Low-light surfaces with the same semantic tokens.": "ألوان داكنة مريحة مع الحفاظ على هوية التطبيق.",
  Light: "فاتح",
  Dark: "داكن",
  Active: "مفعّل",
  "Theme preference saved.": "تم حفظ إعداد المظهر.",
  "Could not save theme:": "تعذر حفظ المظهر:",
  "Your previous theme was restored. Select a theme to try again.": "تمت استعادة المظهر السابق. اختر مرة أخرى للمحاولة.",
  "The preference is persisted via": "يتم حفظ هذا الإعداد عبر",
  "This planner is scoped to 2027. The planner year stored by the settings API is": "هذا المخطط مخصص لعام 2027. السنة المحفوظة في الإعدادات هي",
  "Fixed for this planner": "ثابتة لهذا المخطط",
  Language: "اللغة",
  "Choose your preferred language. Arabic switches the layout to right-to-left.": "اختر لغة التطبيق. عند اختيار العربية يتحول اتجاه الواجهة إلى اليمين لليسار.",
  English: "الإنجليزية",
  Arabic: "العربية",
  "Left-to-right layout": "اتجاه من اليسار إلى اليمين",
  "Right-to-left layout": "اتجاه من اليمين إلى اليسار",
  "Saving language...": "جارٍ حفظ اللغة...",
  "Language preference saved.": "تم حفظ تفضيل اللغة.",
  "Unable to save language.": "تعذر حفظ اللغة.",
  "Overview": "نظرة عامة",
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
  "No tasks yet. Add tasks to see their status breakdown.": "لا توجد مهام بعد. أضف مهامك لعرض توزيع الحالات.",
  "Go to Goals": "الذهاب إلى الأهداف",
  "Go to Tasks": "الذهاب إلى المهام",
  "View all": "عرض الكل",
  View: "عرض",
  Milestones: "المراحل",
  "No goals yet": "لا توجد أهداف بعد",
  "Set a direction for 2027 by creating your first goal, then add milestones and tasks to track progress.": "ابدأ بتحديد هدفك الأول لعام 2027، ثم أضف المراحل والمهام لمتابعة تقدمك.",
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
  "Add manual entry": "إضافة وقت يدوياً",
  "Add manual time entry": "إضافة وقت يدوياً",
  "Time history": "سجل الوقت",
  "No time tracked yet": "لم يتم تسجيل أي وقت بعد",
  "Start the timer above or add a manual historical entry to begin tracking actual work.": "ابدأ المؤقت أو أضف وقتاً يدوياً لتسجيل العمل الذي أنجزته.",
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
  "End time must be after start time.": "يجب أن يكون وقت النهاية بعد وقت البداية.",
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
  "Running": "قيد التشغيل",
  "Delete time entry": "حذف سجل الوقت",
  "Delete entry": "حذف السجل",
  "This action cannot be undone.": "لا يمكن التراجع عن هذا الإجراء.",
  "Select goal": "اختر هدفاً",
  "Goal (required)": "الهدف (مطلوب)",
  "Task (optional)": "المهمة (اختيارية)",
  "Activity date": "تاريخ النشاط",
  "Hours": "الساعات",
  "Minutes": "الدقائق",
  "Description (optional)": "الوصف (اختياري)",
  "Save time": "حفظ الوقت",
  "Add Time": "إضافة وقت",
  "No goal": "بدون هدف",
  "No task": "بدون مهمة",
  "Today": "اليوم",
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
  "Your goals, tasks and time in one place.": "أهدافك ومهامك ووقتك في مكان واحد.",
  "Get started": "ابدأ الآن",
  "Plan your year with clarity.": "خطط لسنتك بوضوح.",
  "A focused workspace for goals, tasks, schedules and real progress.": "مساحة منظمة للأهداف والمهام والمواعيد ومتابعة الإنجاز الفعلي.",
  "2027 Planner": "مخطط 2027",
  "Goal progress": "تقدم الهدف",
  "Completed hours": "الساعات المنجزة",
  "Remaining hours": "الساعات المتبقية",
  "Progress": "التقدم",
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
  "records updated. Existing records were kept.": "سجلات حُدّثت. تم الاحتفاظ بالسجلات الموجودة.",
  "The selected file is not valid JSON.": "الملف المحدد ليس ملف JSON صالحاً.",
  "The selected file is not a supported 2027 Planner backup.": "الملف المحدد ليس نسخة احتياطية مدعومة من مخطط 2027.",
  "Unable to read the selected file. Please try again.": "تعذرت قراءة الملف المحدد. حاول مجدداً.",
  "Download a JSON copy of your goals, tasks, milestones, time entries, schedules and settings. Restoring merges records and does not delete other existing records.": "نزّل نسخة JSON من أهدافك ومهامك ومراحلها وسجلات الوقت والمواعيد والإعدادات. الاستعادة تدمج السجلات ولا تحذف السجلات الأخرى.",
  "Restoring updates matching records, adds missing records and keeps records not present in the file. If validation fails, the transaction is rolled back.": "تحدّث الاستعادة السجلات المتطابقة وتضيف السجلات الناقصة وتحافظ على السجلات غير الموجودة في الملف. عند فشل التحقق يتم التراجع عن العملية كاملة.",
  "Records with matching IDs are updated and missing records are added.": "يتم تحديث السجلات ذات المعرّفات المتطابقة وإضافة السجلات الناقصة.",
  "Existing records not included in the backup are kept.": "يتم الاحتفاظ بالسجلات الموجودة التي لم تتضمنها النسخة الاحتياطية.",
  "Your theme and language preferences are restored.": "تتم استعادة إعدادات المظهر واللغة.",
  "A restore conflict or validation error rolls back the whole operation.": "أي تعارض أو خطأ في التحقق يؤدي إلى التراجع عن العملية كاملة.",
  "Review the actual time recorded for a selected day.": "راجع الوقت الفعلي المسجل لليوم المحدد.",
  "Loading daily activity...": "جارٍ تحميل النشاط اليومي...",
  "Unable to load daily activity": "تعذر تحميل النشاط اليومي",
  "Goal is required.": "الهدف مطلوب.",
  "Hours must be a whole number between 0 and 24.": "يجب أن تكون الساعات عدداً صحيحاً بين 0 و24.",
  "Minutes must be a whole number between 0 and 59.": "يجب أن تكون الدقائق عدداً صحيحاً بين 0 و59.",
  "Duration must be between 1 minute and 24 hours.": "يجب أن تكون المدة بين دقيقة واحدة و24 ساعة.",
  "Use the format YYYY-MM-DD.": "استخدم الصيغة YYYY-MM-DD.",
  "Description must be 5000 characters or fewer.": "يجب ألا يتجاوز الوصف 5000 حرف.",
  "Duration is saved immediately as actual tracked time.": "يتم حفظ المدة فوراً كوقت فعلي مسجل.",
  "Goal": "الهدف",
  "Select a goal": "اختر هدفاً",
  "Active time included when it matches the filters": "يشمل الوقت النشط عند مطابقته لعوامل التصفية",
  "Tasks could not be loaded. You can still start an unassigned timer or add entries without a task.": "تعذر تحميل المهام. لا يزال بإمكانك تسجيل الوقت دون ربطه بمهمة.",
  "Started": "بدأ في",
  "Unassigned time entry": "سجل وقت غير مرتبط",
  "Edit time entry": "تعديل سجل الوقت",
  "Fix the date range above to view history.": "صحح نطاق التاريخ أعلاه لعرض السجل.",

};
 
interface I18nContextValue {
  language: Language;
  isRTL: boolean;
  t: (value: string) => string;
  setLanguage: (language: Language) => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const [language, setLanguageState] = useState<Language>("en");
  const settingsQuery = useQuery({
    queryKey: queryKeys.settings,
    queryFn: getSettings,
    enabled: status === "authenticated",
    staleTime: 60_000,
  });

  useEffect(() => {
    if (settingsQuery.data?.language === "ar" || settingsQuery.data?.language === "en") {
      setLanguageState(settingsQuery.data.language);
    }
  }, [settingsQuery.data?.language, user?.id]);

  useEffect(() => {
    const direction = language === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = language;
    document.documentElement.dir = direction;
    document.body.dir = direction;
  }, [language]);

  const t = useCallback(
    (value: string) => (language === "ar" ? AR[value] ?? value : value),
    [language],
  );
  const setLanguage = useCallback((value: Language) => {
    setLanguageState(value);
  }, []);

  const value = useMemo(
    () => ({ language, isRTL: language === "ar", t, setLanguage }),
    [language, t, setLanguage],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) throw new Error("useI18n must be used inside I18nProvider");
  return context;
}

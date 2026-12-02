/**
 * Reminder delivery. The app only knows about a `Notifier`; how a reminder is shown
 * (in-app toast, browser notification, push, email) is a plug-in decision.
 *
 * To add push later: implement Notifier and pass it to <ReminderWatcher notifier={...} />.
 */
export interface ReminderNotification {
  taskId: string;
  title: string;
  dueAt: string | null;
}

export interface Notifier {
  notify(reminder: ReminderNotification): void;
}

/** Default: show an in-app message through the toast system. */
export function createToastNotifier(show: (message: string) => void): Notifier {
  return {
    notify(reminder) {
      show(`Reminder: ${reminder.title}`);
    },
  };
}

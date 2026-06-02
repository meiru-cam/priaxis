export function getWeekRange(date: Date = new Date()): { start: Date; end: Date; label: string } {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const start = new Date(d.setDate(diff));
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);

    const formatDate = (value: Date) => `${value.getMonth() + 1}/${value.getDate()}`;
    return { start, end, label: `${formatDate(start)} - ${formatDate(end)}` };
}

export function getLatestEligibleWeeklyReviewRange(now: Date = new Date()): { start: Date; end: Date; label: string } {
    const currentWeek = getWeekRange(now);
    const triggerAt = new Date(currentWeek.end);
    triggerAt.setHours(21, 0, 0, 0);

    if (now.getTime() >= triggerAt.getTime()) {
        return currentWeek;
    }

    const previousWeekAnchor = new Date(currentWeek.start);
    previousWeekAnchor.setDate(previousWeekAnchor.getDate() - 1);
    return getWeekRange(previousWeekAnchor);
}


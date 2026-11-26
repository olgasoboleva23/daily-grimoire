// Calendar groups, labels and sorting by time of day.
// the mark of a task's time of day, "" without one
export const daytimeMark = time => ({ morning: "🌅 ", evening: "🌙 " })[time] ?? "";

// morning → none → evening
export const daytimeRank = time => ["morning", null, "evening"].indexOf(time);

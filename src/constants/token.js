export const TOKEN_STATUS = Object.freeze({
  WAITING: "waiting",
  CALLED: "called",
  IN_SERVICE: "in_service",
  COMPLETED: "completed",
  SKIPPED: "skipped",
  CANCELLED: "cancelled",
});

export const TOKEN_PRIORITY = Object.freeze({
  NORMAL: 0,
  ELEVATED: 1,
  HIGH: 2,
});

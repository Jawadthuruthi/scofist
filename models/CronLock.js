import { model, models, Schema } from "mongoose";

/**
 * Tracks daily scheduled job execution to guarantee at-most-once delivery
 * across container restarts and concurrent external/internal cron triggers.
 */
const cronLockSchema = new Schema(
  {
    jobKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["running", "completed", "failed"],
      required: true,
      default: "running",
    },
    source: {
      type: String,
      default: "http",
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    summary: {
      type: Schema.Types.Mixed,
      default: null,
    },
    error: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

const CronLock = models.CronLock || model("CronLock", cronLockSchema);

export default CronLock;

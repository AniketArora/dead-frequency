import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";
const jobs = cronJobs();
jobs.interval("Delete expired data", { minutes: 5 }, internal.game.expire);
export default jobs;

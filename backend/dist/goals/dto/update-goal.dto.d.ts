import { GoalStatus } from "@prisma/client";
export declare class UpdateGoalDto {
    title?: string;
    description?: string | null;
    status?: GoalStatus;
    startDate?: string | null;
    targetDate?: string | null;
}

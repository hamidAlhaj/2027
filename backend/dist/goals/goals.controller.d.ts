import { GoalsService } from "./goals.service";
import { CreateGoalDto } from "./dto/create-goal.dto";
import { UpdateGoalDto } from "./dto/update-goal.dto";
export declare class GoalsController {
    private readonly goalsService;
    constructor(goalsService: GoalsService);
    create(dto: CreateGoalDto): Promise<{
        _count: {
            milestones: number;
            tasks: number;
        };
    } & {
        title: string;
        description: string | null;
        status: import("@prisma/client").$Enums.GoalStatus;
        startDate: Date | null;
        targetDate: Date | null;
        id: string;
        createdAt: Date;
        updatedAt: Date;
    }>;
    findAll(): Promise<({
        _count: {
            milestones: number;
            tasks: number;
        };
    } & {
        title: string;
        description: string | null;
        status: import("@prisma/client").$Enums.GoalStatus;
        startDate: Date | null;
        targetDate: Date | null;
        id: string;
        createdAt: Date;
        updatedAt: Date;
    })[]>;
    findOne(id: string): Promise<{
        milestones: {
            title: string;
            description: string | null;
            id: string;
            createdAt: Date;
            updatedAt: Date;
            sortOrder: number;
            dueDate: Date | null;
            isCompleted: boolean;
            goalId: string;
        }[];
        tasks: {
            title: string;
            description: string | null;
            status: import("@prisma/client").$Enums.TaskStatus;
            id: string;
            createdAt: Date;
            updatedAt: Date;
            sortOrder: number;
            dueDate: Date | null;
            goalId: string | null;
            priority: import("@prisma/client").$Enums.TaskPriority;
            estimatedMinutes: number | null;
            milestoneId: string | null;
            parentId: string | null;
            recurringTaskId: string | null;
            occurrenceDate: Date | null;
            completedAt: Date | null;
        }[];
        _count: {
            milestones: number;
            tasks: number;
        };
    } & {
        title: string;
        description: string | null;
        status: import("@prisma/client").$Enums.GoalStatus;
        startDate: Date | null;
        targetDate: Date | null;
        id: string;
        createdAt: Date;
        updatedAt: Date;
    }>;
    update(id: string, dto: UpdateGoalDto): Promise<{
        _count: {
            milestones: number;
            tasks: number;
        };
    } & {
        title: string;
        description: string | null;
        status: import("@prisma/client").$Enums.GoalStatus;
        startDate: Date | null;
        targetDate: Date | null;
        id: string;
        createdAt: Date;
        updatedAt: Date;
    }>;
    remove(id: string): Promise<{
        message: string;
        id: string;
    }>;
}

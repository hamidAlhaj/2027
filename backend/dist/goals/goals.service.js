"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GoalsService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
let GoalsService = class GoalsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async create(dto) {
        if (dto.startDate &&
            dto.targetDate &&
            new Date(dto.targetDate) < new Date(dto.startDate)) {
            throw new common_1.BadRequestException("Target date cannot be earlier than start date");
        }
        return this.prisma.goal.create({
            data: {
                title: dto.title,
                description: dto.description,
                status: dto.status,
                startDate: dto.startDate ? new Date(dto.startDate) : null,
                targetDate: dto.targetDate ? new Date(dto.targetDate) : null,
            },
            include: {
                _count: {
                    select: {
                        tasks: true,
                        milestones: true,
                    },
                },
            },
        });
    }
    async findAll() {
        return this.prisma.goal.findMany({
            orderBy: {
                createdAt: "desc",
            },
            include: {
                _count: {
                    select: {
                        tasks: true,
                        milestones: true,
                    },
                },
            },
        });
    }
    async findOne(id) {
        const goal = await this.prisma.goal.findUnique({
            where: { id },
            include: {
                milestones: {
                    orderBy: {
                        sortOrder: "asc",
                    },
                },
                tasks: {
                    orderBy: {
                        sortOrder: "asc",
                    },
                },
                _count: {
                    select: {
                        tasks: true,
                        milestones: true,
                    },
                },
            },
        });
        if (!goal) {
            throw new common_1.NotFoundException(`Goal with ID ${id} not found`);
        }
        return goal;
    }
    async update(id, dto) {
        const existingGoal = await this.prisma.goal.findUnique({
            where: { id },
        });
        if (!existingGoal) {
            throw new common_1.NotFoundException(`Goal with ID ${id} not found`);
        }
        const startDate = dto.startDate !== undefined
            ? dto.startDate
                ? new Date(dto.startDate)
                : null
            : existingGoal.startDate;
        const targetDate = dto.targetDate !== undefined
            ? dto.targetDate
                ? new Date(dto.targetDate)
                : null
            : existingGoal.targetDate;
        if (startDate && targetDate && targetDate < startDate) {
            throw new common_1.BadRequestException("Target date cannot be earlier than start date");
        }
        return this.prisma.goal.update({
            where: { id },
            data: {
                ...(dto.title !== undefined && { title: dto.title }),
                ...(dto.description !== undefined && {
                    description: dto.description,
                }),
                ...(dto.status !== undefined && { status: dto.status }),
                ...(dto.startDate !== undefined && { startDate }),
                ...(dto.targetDate !== undefined && { targetDate }),
            },
            include: {
                _count: {
                    select: {
                        tasks: true,
                        milestones: true,
                    },
                },
            },
        });
    }
    async remove(id) {
        const goal = await this.prisma.goal.findUnique({
            where: { id },
        });
        if (!goal) {
            throw new common_1.NotFoundException(`Goal with ID ${id} not found`);
        }
        await this.prisma.goal.delete({
            where: { id },
        });
        return {
            message: "Goal deleted successfully",
            id,
        };
    }
};
exports.GoalsService = GoalsService;
exports.GoalsService = GoalsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], GoalsService);
//# sourceMappingURL=goals.service.js.map
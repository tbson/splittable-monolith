import { Hono } from "hono";
import type { AppEnv } from "#server/env.ts";
import { owner, signedIn } from "#server/modules/identity/api/index.ts";
import { addMemberHandler } from "#server/modules/membership/usecase/add-member/index.ts";
import {
    addMemberParamsVldt,
    addMemberVldt
} from "#server/modules/membership/usecase/add-member/vldt.ts";
import { createTeamHandler } from "#server/modules/membership/usecase/create-team/index.ts";
import { createTeamVldt } from "#server/modules/membership/usecase/create-team/vldt.ts";
import { listMembersHandler } from "#server/modules/membership/usecase/list-members/index.ts";
import { listMembersVldt } from "#server/modules/membership/usecase/list-members/vldt.ts";
import { listTeamsHandler } from "#server/modules/membership/usecase/list-teams/index.ts";

export const membershipRouter = new Hono<AppEnv>()
    .get("/", signedIn(), listTeamsHandler)
    .post("/", signedIn(), createTeamVldt, createTeamHandler)
    .get("/:id/members", signedIn(), listMembersVldt, listMembersHandler)
    .post("/:id/members", owner(), addMemberParamsVldt, addMemberVldt, addMemberHandler);

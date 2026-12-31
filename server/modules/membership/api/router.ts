import { Hono } from "hono";
import type { AppEnv } from "#server/env.ts";
import { owner, signedIn } from "#server/modules/identity/api/index.ts";
import { addMemberAction } from "#server/modules/membership/api/action/add-member/index.ts";
import {
    addMemberParamsVldt,
    addMemberVldt
} from "#server/modules/membership/api/action/add-member/vldt.ts";
import { createTeamAction } from "#server/modules/membership/api/action/create-team/index.ts";
import { createTeamVldt } from "#server/modules/membership/api/action/create-team/vldt.ts";
import { listMembersAction } from "#server/modules/membership/api/action/list-members/index.ts";
import { listMembersVldt } from "#server/modules/membership/api/action/list-members/vldt.ts";
import { listTeamsAction } from "#server/modules/membership/api/action/list-teams/index.ts";

export const membershipRouter = new Hono<AppEnv>()
    .get("/", signedIn(), listTeamsAction)
    .post("/", signedIn(), createTeamVldt, createTeamAction)
    .get("/:id/members", signedIn(), listMembersVldt, listMembersAction)
    .post("/:id/members", owner(), addMemberParamsVldt, addMemberVldt, addMemberAction);

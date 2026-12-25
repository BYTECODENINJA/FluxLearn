import { describe, it, expect } from "vitest";
import request from "supertest";
import type { Types } from "mongoose";
import {
  AuditLog,
  HostelAllocation,
  HostelRoom,
  LibraryLoan,
  Student,
  TransportAssignment,
  TransportRoute,
} from "@fluxlearn/db";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool, makeMember } from "../../../test/factories.js";

bootIntegrationSuite();

type Agent = ReturnType<typeof request.agent>;
async function login(email: string, password: string) {
  const agent = request.agent((await startTestEnv()).app);
  const res = await agent.post("/api/v1/auth/login").send({ email, password });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  const csrf = await agent.get("/api/v1/auth/csrf");
  return { agent, csrf: csrf.body.data.csrfToken as string };
}
function client(agent: Agent, csrf: string) {
  return {
    get: (path: string, query?: object) =>
      agent.get(`/api/v1${path}`).query(query as never),
    post: (path: string, body?: object) =>
      agent.post(`/api/v1${path}`).set("x-csrf-token", csrf).send(body),
    patch: (path: string, body: object) =>
      agent.patch(`/api/v1${path}`).set("x-csrf-token", csrf).send(body),
    del: (path: string) =>
      agent.delete(`/api/v1${path}`).set("x-csrf-token", csrf),
  };
}
async function adminClient(name: string, email: string) {
  const { school, admin, adminPassword } = await makeActiveSchool({
    name,
    adminEmail: email,
  });
  const { agent, csrf } = await login(admin.email, adminPassword);
  return { school, admin, agent, api: client(agent, csrf) };
}
async function addStudent(schoolId: Types.ObjectId, n: number) {
  return Student.create({
    schoolId,
    admissionNumber: `ADM-${n}`,
    firstName: `Student${n}`,
    lastName: "Test",
  });
}

describe("transport and hostel operations", () => {
  it("routes, riders, moves, capacity, deletion, isolation, permissions", async () => {
    const a = await adminClient("Alpha", "admin@alpha.test");
    const b = await adminClient("Beta", "admin@beta.test");

    expect((await a.api.post("/transport/routes", { name: "" })).status).toBe(
      400
    );
    const routeRes = await a.api.post("/transport/routes", {
      name: "North loop",
      vehicleNumber: "BUS-1",
      driverName: "Dan",
      driverPhone: "+1 555 0100",
      capacity: 2,
      stops: [
        { name: "Market", time: "07:30" },
        { name: "Old Mill", time: "" },
      ],
    });
    expect(routeRes.status, JSON.stringify(routeRes.body)).toBe(201);
    const route = routeRes.body.data;
    expect(route).toMatchObject({
      name: "North loop",
      capacity: 2,
      riders: 0,
      stops: [
        { name: "Market", time: "07:30" },
        { name: "Old Mill", time: "" },
      ],
    });

    const route2Res = await a.api.post("/transport/routes", {
      name: "South loop",
      capacity: 2,
    });
    expect(route2Res.status).toBe(201);
    const route2 = route2Res.body.data;

    const patched = await a.api.patch(`/transport/routes/${route._id}`, {
      capacity: 3,
      stops: [{ name: "Market", time: "07:15" }],
    });
    expect(patched.status, JSON.stringify(patched.body)).toBe(200);
    expect(patched.body.data).toMatchObject({ capacity: 3, riders: 0 });
    expect(patched.body.data.stops).toHaveLength(1);
    expect(
      (await a.api.patch(`/transport/routes/${route._id}`, { capacity: 2 }))
        .status
    ).toBe(200);

    // tenant isolation
    expect((await b.api.get("/transport/routes")).body.data).toHaveLength(0);
    expect(
      (await b.api.patch(`/transport/routes/${route._id}`, { name: "Hacked" }))
        .status
    ).toBe(404);
    expect((await b.api.del(`/transport/routes/${route._id}`)).status).toBe(
      404
    );
    expect(
      (await b.api.get(`/transport/routes/${route._id}/riders`)).status
    ).toBe(404);

    const s1 = await addStudent(a.school._id, 1);
    const s2 = await addStudent(a.school._id, 2);
    const s3 = await addStudent(a.school._id, 3);
    const sB = await addStudent(b.school._id, 4);

    // invalid/missing
    expect(
      (
        await a.api.post(`/transport/routes/${route._id}/riders`, {
          studentId: "bad",
        })
      ).status
    ).toBe(400);
    expect(
      (
        await a.api.post(`/transport/routes/${route._id}/riders`, {
          studentId: sB._id.toString(),
        })
      ).status
    ).toBe(404);
    expect(
      (
        await a.api.post(`/transport/routes/${route._id}/riders`, {
          studentId: s1._id.toString(),
        })
      ).status
    ).toBe(201);

    const riders1 = await a.api.get(`/transport/routes/${route._id}/riders`);
    expect(riders1.status).toBe(200);
    expect(riders1.body.data).toHaveLength(1);
    expect(riders1.body.data[0]).toMatchObject({
      studentId: s1._id.toString(),
      name: "Student1 Test",
      admissionNumber: "ADM-1",
      stopName: "",
    });

    // same route blocked
    expect(
      (
        await a.api.post(`/transport/routes/${route._id}/riders`, {
          studentId: s1._id.toString(),
        })
      ).status
    ).toBe(409);
    // capacity full
    expect(
      (
        await a.api.post(`/transport/routes/${route._id}/riders`, {
          studentId: s2._id.toString(),
          stopName: "Market",
        })
      ).status
    ).toBe(201);
    expect(
      (
        await a.api.post(`/transport/routes/${route._id}/riders`, {
          studentId: s3._id.toString(),
        })
      ).status
    ).toBe(409);
    // capacity below riders blocked
    expect(
      (await a.api.patch(`/transport/routes/${route._id}`, { capacity: 1 }))
        .status
    ).toBe(409);
    // delete with riders blocked
    expect((await a.api.del(`/transport/routes/${route._id}`)).status).toBe(
      409
    );

    // move s1 to route2
    const move = await a.api.post(`/transport/routes/${route2._id}/riders`, {
      studentId: s1._id.toString(),
      stopName: "South",
    });
    expect(move.status, JSON.stringify(move.body)).toBe(201);
    expect(move.body.data).toMatchObject({
      moved: true,
      stopName: "South",
      name: "Student1 Test",
    });
    const oldRiders = await a.api.get(`/transport/routes/${route._id}/riders`);
    const oldRiderRows = oldRiders.body.data as { studentId: string }[];
    expect(oldRiderRows.map((r) => r.studentId)).toEqual([s2._id.toString()]);
    const routeRows = (await a.api.get("/transport/routes")).body.data as {
      _id: string;
      riders: number;
    }[];
    expect(routeRows.find((r) => r._id === route._id)?.riders).toBe(1);
    expect(routeRows.find((r) => r._id === route2._id)?.riders).toBe(1);

    // remove rider
    const assignment2 = (
      await a.api.get(`/transport/routes/${route2._id}/riders`)
    ).body.data[0];
    expect(
      (
        await b.api.del(
          `/transport/routes/${route2._id}/riders/${assignment2._id}`
        )
      ).status
    ).toBe(404);
    expect(
      (
        await a.api.del(
          `/transport/routes/${route2._id}/riders/${assignment2._id}`
        )
      ).status
    ).toBe(204);
    expect(
      (
        await a.api.del(
          `/transport/routes/${route2._id}/riders/${assignment2._id}`
        )
      ).status
    ).toBe(404);
    expect((await a.api.del(`/transport/routes/${route2._id}`)).status).toBe(
      204
    );
    expect((await a.api.get("/transport/routes")).body.data).toHaveLength(1);

    // released assignment allows old route later; finish remove and delete
    const assignment = (
      await a.api.get(`/transport/routes/${route._id}/riders`)
    ).body.data[0];
    expect(
      (
        await a.api.del(
          `/transport/routes/${route._id}/riders/${assignment._id}`
        )
      ).status
    ).toBe(204);
    expect((await a.api.del(`/transport/routes/${route._id}`)).status).toBe(
      204
    );
    expect((await a.api.get("/transport/routes")).body.data).toHaveLength(0);
    expect(await TransportRoute.findOne({ _id: route._id })).toBeNull();
    expect(
      await TransportRoute.findOne({ _id: route._id, deletedAt: { $ne: null } })
    ).toBeTruthy();
    expect(
      await TransportAssignment.findOne({ _id: assignment._id })
    ).toBeNull();
    expect(
      await TransportAssignment.findOne({
        _id: assignment._id,
        deletedAt: { $ne: null },
      })
    ).toBeTruthy();

    const actions = await AuditLog.find({ action: /^transport\./u }).distinct(
      "action"
    );
    expect(actions).toEqual(
      expect.arrayContaining([
        "transport.route.create",
        "transport.route.update",
        "transport.route.delete",
        "transport.rider.assign",
        "transport.rider.remove",
      ])
    );

    // accountant can read, teacher cannot
    const acc = await makeMember({
      schoolId: a.school._id,
      role: "accountant",
      email: "acc@alpha.test",
    });
    const accLogin = await login(acc.user.email, acc.password);
    const accApi = client(accLogin.agent, accLogin.csrf);
    expect((await accApi.get("/transport/routes")).status).toBe(200);
    expect(
      (await accApi.post("/transport/routes", { name: "Nope" })).status
    ).toBe(403);
    const t = await makeMember({
      schoolId: a.school._id,
      role: "teacher",
      email: "teacher@alpha.test",
    });
    const tLogin = await login(t.user.email, t.password);
    expect(
      (await client(tLogin.agent, tLogin.csrf).get("/transport/routes")).status
    ).toBe(403);
  });

  it("rooms, occupants, moves, capacity, deletion, isolation, permissions", async () => {
    const a = await adminClient("Alpha", "admin@alpha.test");
    const b = await adminClient("Beta", "admin@beta.test");

    expect(
      (await a.api.post("/hostel/rooms", { building: "", roomNumber: "1" }))
        .status
    ).toBe(400);
    expect(
      (
        await a.api.post("/hostel/rooms", {
          building: "A",
          roomNumber: "1",
          capacity: 0,
        })
      ).status
    ).toBe(400);
    const roomRes = await a.api.post("/hostel/rooms", {
      building: "Nile",
      roomNumber: "101",
      floor: "2",
      gender: "boys",
      capacity: 2,
    });
    expect(roomRes.status, JSON.stringify(roomRes.body)).toBe(201);
    const room = roomRes.body.data;
    expect(room).toMatchObject({
      building: "Nile",
      roomNumber: "101",
      floor: "2",
      gender: "boys",
      capacity: 2,
      occupied: 0,
    });
    expect(
      (
        await a.api.post("/hostel/rooms", {
          building: "Nile",
          roomNumber: "101",
        })
      ).status
    ).toBe(409);
    const room2Res = await a.api.post("/hostel/rooms", {
      building: "Nile",
      roomNumber: "102",
      capacity: 2,
    });
    expect(room2Res.status).toBe(201);
    const room2 = room2Res.body.data;

    // patch same room doesn't clash itself; duplicate rename clashes
    expect(
      (
        await a.api.patch(`/hostel/rooms/${room._id}`, {
          roomNumber: "101",
          floor: "3",
        })
      ).status
    ).toBe(200);
    expect(
      (await a.api.patch(`/hostel/rooms/${room2._id}`, { roomNumber: "101" }))
        .status
    ).toBe(409);

    // isolation
    expect((await b.api.get("/hostel/rooms")).body.data).toHaveLength(0);
    expect(
      (await b.api.patch(`/hostel/rooms/${room._id}`, { floor: "X" })).status
    ).toBe(404);
    expect((await b.api.del(`/hostel/rooms/${room._id}`)).status).toBe(404);
    expect(
      (await b.api.get(`/hostel/rooms/${room._id}/occupants`)).status
    ).toBe(404);

    const s1 = await addStudent(a.school._id, 1);
    const s2 = await addStudent(a.school._id, 2);
    const s3 = await addStudent(a.school._id, 3);
    const sB = await addStudent(b.school._id, 4);

    expect(
      (
        await a.api.post(`/hostel/rooms/${room._id}/occupants`, {
          studentId: "bad",
        })
      ).status
    ).toBe(400);
    expect(
      (
        await a.api.post(`/hostel/rooms/${room._id}/occupants`, {
          studentId: sB._id.toString(),
        })
      ).status
    ).toBe(404);

    const alloc1 = await a.api.post(`/hostel/rooms/${room._id}/occupants`, {
      studentId: s1._id.toString(),
    });
    expect(alloc1.status, JSON.stringify(alloc1.body)).toBe(201);
    expect(alloc1.body.data).toMatchObject({
      moved: false,
      studentId: s1._id.toString(),
      name: "Student1 Test",
    });
    expect(
      (
        await a.api.post(`/hostel/rooms/${room._id}/occupants`, {
          studentId: s1._id.toString(),
        })
      ).status
    ).toBe(409);
    expect(
      (
        await a.api.post(`/hostel/rooms/${room._id}/occupants`, {
          studentId: s2._id.toString(),
        })
      ).status
    ).toBe(201);
    expect(
      (
        await a.api.post(`/hostel/rooms/${room._id}/occupants`, {
          studentId: s3._id.toString(),
        })
      ).status
    ).toBe(409);

    const roomRows = (await a.api.get("/hostel/rooms")).body.data as {
      _id: string;
      occupied: number;
    }[];
    expect(roomRows.find((r) => r._id === room._id)?.occupied).toBe(2);
    expect(
      (await a.api.patch(`/hostel/rooms/${room._id}`, { capacity: 1 })).status
    ).toBe(409);
    expect((await a.api.del(`/hostel/rooms/${room._id}`)).status).toBe(409);

    const occ = await a.api.get(`/hostel/rooms/${room._id}/occupants`);
    expect(occ.body.data).toHaveLength(2);
    expect(occ.body.data[0]).toMatchObject({
      studentId: s1._id.toString(),
      name: "Student1 Test",
      admissionNumber: "ADM-1",
    });

    // move s1 to room2
    const move = await a.api.post(`/hostel/rooms/${room2._id}/occupants`, {
      studentId: s1._id.toString(),
    });
    expect(move.status, JSON.stringify(move.body)).toBe(201);
    expect(move.body.data).toMatchObject({
      moved: true,
      studentId: s1._id.toString(),
    });
    const remaining = (await a.api.get(`/hostel/rooms/${room._id}/occupants`))
      .body.data as { studentId: string }[];
    expect(remaining.map((r) => r.studentId)).toEqual([s2._id.toString()]);
    expect(
      (await a.api.get(`/hostel/rooms/${room2._id}/occupants`)).body.data
    ).toHaveLength(1);
    expect(
      await HostelAllocation.countDocuments({
        studentId: s1._id,
        vacatedAt: null,
        deletedAt: null,
      })
    ).toBe(1);

    // vacate
    const occ2 = (await a.api.get(`/hostel/rooms/${room2._id}/occupants`)).body
      .data[0];
    expect(
      (
        await b.api.post(
          `/hostel/rooms/${room2._id}/occupants/${occ2._id}/vacate`
        )
      ).status
    ).toBe(404);
    expect(
      (
        await a.api.post(
          `/hostel/rooms/${room2._id}/occupants/${occ2._id}/vacate`
        )
      ).status
    ).toBe(204);
    expect(
      (
        await a.api.post(
          `/hostel/rooms/${room2._id}/occupants/${occ2._id}/vacate`
        )
      ).status
    ).toBe(404);
    expect(
      (await a.api.get(`/hostel/rooms/${room2._id}/occupants`)).body.data
    ).toHaveLength(0);
    expect((await a.api.del(`/hostel/rooms/${room2._id}`)).status).toBe(204);

    // empty old room and delete, then recreate same name/number
    const occ1 = (await a.api.get(`/hostel/rooms/${room._id}/occupants`)).body
      .data[0];
    expect(
      (
        await a.api.post(
          `/hostel/rooms/${room._id}/occupants/${occ1._id}/vacate`
        )
      ).status
    ).toBe(204);
    expect((await a.api.del(`/hostel/rooms/${room._id}`)).status).toBe(204);
    expect((await a.api.get("/hostel/rooms")).body.data).toHaveLength(0);
    expect(await HostelRoom.findOne({ _id: room._id })).toBeNull();
    expect(
      await HostelRoom.findOne({ _id: room._id, deletedAt: { $ne: null } })
    ).toBeTruthy();
    const recreated = await a.api.post("/hostel/rooms", {
      building: "Nile",
      roomNumber: "101",
    });
    expect(recreated.status, JSON.stringify(recreated.body)).toBe(201);

    const actions = await AuditLog.find({ action: /^hostel\./u }).distinct(
      "action"
    );
    expect(actions).toEqual(
      expect.arrayContaining([
        "hostel.room.create",
        "hostel.room.update",
        "hostel.room.delete",
        "hostel.allocate",
        "hostel.vacate",
      ])
    );

    const acc = await makeMember({
      schoolId: a.school._id,
      role: "accountant",
      email: "acc@alpha.test",
    });
    const accLogin = await login(acc.user.email, acc.password);
    const accApi = client(accLogin.agent, accLogin.csrf);
    expect((await accApi.get("/hostel/rooms")).status).toBe(200);
    expect(
      (await accApi.post("/hostel/rooms", { building: "No", roomNumber: "1" }))
        .status
    ).toBe(403);
    const t = await makeMember({
      schoolId: a.school._id,
      role: "teacher",
      email: "teacher@alpha.test",
    });
    const tLogin = await login(t.user.email, t.password);
    expect(
      (await client(tLogin.agent, tLogin.csrf).get("/hostel/rooms")).status
    ).toBe(403);
  });

  it("student services returns transport, hostel and library", async () => {
    const a = await adminClient("Alpha", "admin@alpha.test");
    const student = await addStudent(a.school._id, 9);
    const member = await makeMember({
      schoolId: a.school._id,
      role: "student",
      email: "stu@alpha.test",
    });
    student.userId = member.user._id;
    await student.save();

    const route = (
      await a.api.post("/transport/routes", {
        name: "North",
        vehicleNumber: "BUS-9",
        driverName: "Dan",
        driverPhone: "+1 555 0100",
        stops: [{ name: "Market", time: "07:30" }],
      })
    ).body.data;
    expect(
      (
        await a.api.post(`/transport/routes/${route._id}/riders`, {
          studentId: student._id.toString(),
          stopName: "Market",
        })
      ).status
    ).toBe(201);

    const room = (
      await a.api.post("/hostel/rooms", {
        building: "Nile",
        roomNumber: "204",
        floor: "2",
      })
    ).body.data;
    expect(
      (
        await a.api.post(`/hostel/rooms/${room._id}/occupants`, {
          studentId: student._id.toString(),
        })
      ).status
    ).toBe(201);

    const book = (
      await a.api.post("/library/books", { title: "Dune", author: "Frank" })
    ).body.data;
    const due = new Date(Date.now() + 3 * 86400000).toISOString();
    expect(
      (
        await a.api.post("/library/loans", {
          bookId: book._id,
          borrowerType: "student",
          borrowerId: student._id.toString(),
          dueAt: due,
        })
      ).status
    ).toBe(201);

    const res = await a.api.get(`/student-records/${student._id}/services`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data.transport).toMatchObject({
      route: "North",
      vehicleNumber: "BUS-9",
      driverName: "Dan",
      driverPhone: "+1 555 0100",
      stop: "Market",
      pickupTime: "07:30",
    });
    expect(res.body.data.hostel).toMatchObject({
      building: "Nile",
      roomNumber: "204",
      floor: "2",
    });
    expect(typeof res.body.data.hostel.since).toBe("string");
    expect(res.body.data.loans).toHaveLength(1);
    expect(res.body.data.loans[0]).toMatchObject({
      title: "Dune",
      overdue: false,
    });
    expect(res.body.data.loans[0]._id).toBeTruthy();

    // self can read their services
    const self = await login(member.user.email, member.password);
    const selfRes = await client(self.agent, self.csrf).get(
      `/student-records/${student._id}/services`
    );
    expect(selfRes.status, JSON.stringify(selfRes.body)).toBe(200);
    expect(selfRes.body.data.transport.route).toBe("North");

    // unpaid loan becomes overdue
    await LibraryLoan.updateMany(
      { studentId: student._id },
      { $set: { dueAt: new Date(Date.now() - 86400000) } }
    );
    const overdue = await a.api.get(`/student-records/${student._id}/services`);
    expect(overdue.body.data.loans[0].overdue).toBe(true);

    // no data -> nulls
    const s2 = await addStudent(a.school._id, 10);
    const empty = await a.api.get(`/student-records/${s2._id}/services`);
    expect(empty.body.data).toEqual({
      transport: null,
      hostel: null,
      loans: [],
    });
  });
});

import { Activity, Team, User, Workout } from '../models/index.js';
import mongoose from 'mongoose';

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw Object.assign(new Error('Activity details are required'), { status: 400 });
  }

  const { userId, teamId, type, minutes } = input as {
    userId?: unknown;
    teamId?: unknown;
    type?: unknown;
    minutes?: unknown;
  };

  if (
    typeof userId !== 'string'
    || typeof teamId !== 'string'
    || !mongoose.isObjectIdOrHexString(userId)
    || !mongoose.isObjectIdOrHexString(teamId)
  ) {
    throw Object.assign(new Error('A valid user ID and team ID are required'), { status: 400 });
  }
  if (typeof type !== 'string' || type.trim().length === 0) {
    throw Object.assign(new Error('A valid activity type is required'), { status: 400 });
  }
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) {
    throw Object.assign(new Error('Minutes must be a positive number'), { status: 400 });
  }

  const [user, team] = await Promise.all([
    User.findById(userId).lean(),
    Team.findById(teamId).lean(),
  ]);
  if (!user) {
    throw Object.assign(new Error('User not found'), { status: 404 });
  }
  if (!team) {
    throw Object.assign(new Error('Team not found'), { status: 404 });
  }

  const activity = await Activity.create({
    user: userId,
    team: teamId,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
  return activity.toObject();
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw Object.assign(new Error('Team details are required'), { status: 400 });
  }

  const { name, mascot, members = [] } = input as {
    name?: unknown;
    mascot?: unknown;
    members?: unknown;
  };
  if (typeof name !== 'string' || name.trim().length === 0) {
    throw Object.assign(new Error('Team name is required'), { status: 400 });
  }
  if (typeof mascot !== 'string' || mascot.trim().length === 0) {
    throw Object.assign(new Error('Team mascot is required'), { status: 400 });
  }
  if (!Array.isArray(members)) {
    throw Object.assign(new Error('Team members must be an array'), { status: 400 });
  }

  const memberIds = members.filter((member): member is string => typeof member === 'string');
  if (
    memberIds.length !== members.length
    || memberIds.some((memberId) => !mongoose.isObjectIdOrHexString(memberId))
  ) {
    throw Object.assign(new Error('Team members must contain valid user IDs'), { status: 400 });
  }

  const existingUsers = await User.find({ _id: { $in: memberIds } }).select('_id').lean();
  if (existingUsers.length !== memberIds.length) {
    throw Object.assign(new Error('One or more team members were not found'), { status: 400 });
  }

  const team = await Team.create({
    name: name.trim(),
    mascot: mascot.trim(),
    members: memberIds,
  });
  if (memberIds.length > 0) {
    await User.updateMany({ _id: { $in: memberIds } }, { $set: { team: team._id } });
  }
  return team.toObject();
}

export async function getLeaderboard() {
  const totals = await Activity.aggregate([
    {
      $group: {
        _id: '$team',
        totalPoints: { $sum: '$points' },
      },
    },
  ]);
  const teamIds = totals.map((entry) => entry._id);
  const teams = await Team.find({ _id: { $in: teamIds } }).lean();
  const teamNames = new Map(teams.map((team) => [team._id.toString(), team.name]));

  return totals
    .filter((entry) => teamNames.has(entry._id?.toString()))
    .map((entry) => ({
      teamName: teamNames.get(entry._id.toString()),
      totalPoints: entry.totalPoints,
    }))
    .sort((left, right) =>
      right.totalPoints - left.totalPoints
      || String(left.teamName).localeCompare(String(right.teamName)),
    )
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: userEmail }).lean();
  if (!user) {
    throw Object.assign(new Error('User not found'), { status: 404 });
  }

  const recentActivities = await Activity.find({ user: user._id })
    .sort({ occurredAt: -1 })
    .limit(5)
    .lean();
  const activityTypes = recentActivities.map((activity) => activity.type);

  const focusMatches = new Set<string>();
  if (user.fitnessGoal) focusMatches.add(user.fitnessGoal);
  for (const type of activityTypes) {
    if (type === 'run' || type === 'cycle' || type === 'walk') focusMatches.add('endurance');
    if (type === 'strength' || type === 'weights') focusMatches.add('strength');
  }

  const workouts = await Workout.find().lean();
  if (workouts.length === 0) return [];

  const matching = workouts.find((workout) => focusMatches.has(workout.focus))
    ?? workouts[0];
  const reasonParts = [
    user.fitnessGoal ? `supports your ${user.fitnessGoal} goal` : '',
    activityTypes.length > 0 ? `matches your recent ${activityTypes[0]} activity` : '',
  ].filter(Boolean);

  return [{
    ...matching,
    reason: reasonParts.length > 0
      ? `Recommended because it ${reasonParts.join(' and ')}.`
      : 'Recommended for a balanced fitness routine.',
  }];
}

export { User };

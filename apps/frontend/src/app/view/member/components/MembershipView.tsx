import { BodyShort } from "@navikt/ds-react";
import { useCallback, useEffect, useState } from "react";
import type {
	HistoryEntry,
	Me,
	ParticipantSeasonScore,
	ProgramParticipant,
} from "@/app/utils/Variables";
import Loading from "@/app/view/Loading";
import { Apies } from "@/app/shared/hooks/Apies";
import { notifyMembershipChanged } from "@/app/shared/hooks/UseMe";
import { JoinedMembershipView } from "@/app/view/member/components/JoinedMembershipView";
import { JoinProgramView } from "@/app/view/member/components/JoinProgramView";
import { LeaveProgramModal } from "@/app/view/member/modal/LeaveProgramModal";
import { OverviewParticipationCard } from "./OverviewParticipationCard";
import "../../../style/home/MembershipView.css";

export function MembershipView({
	me,
	onMembershipChanged,
	overview,
}: {
	me: Me;
	onMembershipChanged?: (updated: Me) => void;
	overview?: {
		score: ParticipantSeasonScore | null;
		scoreLoading: boolean;
		activities: HistoryEntry[];
		activitiesLoading: boolean;
		activitiesFailed: boolean;
	};
}) {
	const [userData, setMe] = useState(me);
	const [loading, setLoading] = useState(me.isParticipant);
	const [participant, setParticipant] = useState<ProgramParticipant | null>(null);
	const [fetchFailed, setFetchFailed] = useState(false);
	const [leaveOpen, setLeaveOpen] = useState(false);
	const [pending, setPending] = useState(false);
	const [actionError, setActionError] = useState<string | null>(null);

	const refreshMembership = useCallback(async (notify = false) => {
		try {
			const result = await Apies.fetchMembership();
			if (!result) throw new Error("Failed to fetch membership");
			const updatedMe = { ...me, isParticipant: true, isActive: result.active };
			setMe(updatedMe);
			if (!me.isParticipant || me.isActive !== result.active) {
				onMembershipChanged?.(updatedMe);
			}
			if (notify) notifyMembershipChanged(updatedMe);
			setParticipant(result);
			setFetchFailed(false);
			return true;
		} catch (error) {
			console.error("Failed to refresh membership:", error);
			setFetchFailed(true);
			return false;
		}
	}, [me, onMembershipChanged]);

	useEffect(() => {
		if (!me.isParticipant) return;
		refreshMembership().finally(() => setLoading(false));
	}, [me.isParticipant, refreshMembership]);

	const enroll = async () => {
		const enrolled = await Apies.joinProgram();
		if (!enrolled) return false;
		return refreshMembership(true);
	};

	const changeParticipation = async (leave: boolean) => {
		if (pending) return;
		setPending(true);
		setActionError(null);
		try {
			if (leave) await Apies.leaveProgram();
			else if (!(await Apies.joinProgram())) throw new Error("We couldn't rejoin the program. Try again.");
			const updatedMe = { ...userData, isActive: !leave };
			setMe(updatedMe);
			onMembershipChanged?.(updatedMe);
			notifyMembershipChanged(updatedMe);
			setLeaveOpen(false);
			await refreshMembership();
		} catch (error) {
			console.error("Failed to change participation:", error);
			setActionError(error instanceof Error ? error.message : "We couldn't change your participation. Try again.");
		} finally {
			setPending(false);
		}
	};

	if (loading) return <Loading />;
	if (!userData.isParticipant) return <JoinProgramView onEnroll={enroll} />;
	if (fetchFailed || !participant) {
		return <BodyShort>We couldn't fetch your participant details. Try again later.</BodyShort>;
	}

	if (overview) {
		return (
			<OverviewParticipationCard
				participant={participant}
				score={overview.score}
				scoreLoading={overview.scoreLoading}
				activities={overview.activities}
				activitiesLoading={overview.activitiesLoading}
				activitiesFailed={overview.activitiesFailed}
				confirmingLeave={leaveOpen}
				pending={pending}
				actionError={actionError}
				onRequestLeave={() => {
					setActionError(null);
					setLeaveOpen(true);
				}}
				onCancelLeave={() => setLeaveOpen(false)}
				onConfirmLeave={() => void changeParticipation(true)}
				onRejoin={() => void changeParticipation(false)}
			/>
		);
	}

	return (
		<>
			<JoinedMembershipView
				participant={participant}
				onLeave={() => {
					setActionError(null);
					setLeaveOpen(true);
				}}
				onRejoin={() => changeParticipation(false)}
				pending={pending}
				error={leaveOpen ? null : actionError}
			/>
			<LeaveProgramModal
				open={leaveOpen}
				onClose={() => setLeaveOpen(false)}
				onConfirm={() => changeParticipation(true)}
				loading={pending}
				error={actionError}
			/>
		</>
	);
}

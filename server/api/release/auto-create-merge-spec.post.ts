import { getThisWeekVersionsForEvent } from "../../utils/releaseServiceEvent";
import { DEFAULT_RELEASE_PROJECT_ID } from "../../utils/releaseService";
import useRedmineAPI from "../../../app/composables/useRedmineAPI";
import {
    createMergeSpecsForVersions,
    defaultMergeSpecDeps,
    readMergeSpecParameters,
    relateRedmineIssues,
} from "../../utils/mergeSpecService";

// Creates "Program Spec (For Merge)" for this week's version(s) and links it "Related to" the previous round's issue.
export default defineEventHandler(async (event) => {
    const query = getQuery(event);
    const filterProjectId = query.projectId ? Number(query.projectId) : DEFAULT_RELEASE_PROJECT_ID;

    let params;
    try {
        params = readMergeSpecParameters();
    } catch (error) {
        throw createError({ statusCode: 500, statusMessage: (error as Error).message });
    }

    const versions = await getThisWeekVersionsForEvent(event, filterProjectId);

    const config = useRuntimeConfig(event);
    const requestHeaders = getRequestHeaders(event);
    const { createBaseRedmineHeader } = useRedmineAPI();
    const redmineHeaders = createBaseRedmineHeader(requestHeaders) as Record<string, string>;

    const results = await createMergeSpecsForVersions(versions, params, {
        ...defaultMergeSpecDeps(),
        // Same internal route the /devtrackers page uses, so type 1101 resolves to tracker 11 + its own template.
        createIssue: (devTrackerRequest) => $fetch<number | string>('/api/devtrackers', {
            method: 'POST',
            body: { DevTrackerRequest: devTrackerRequest },
            headers: requestHeaders as Record<string, string>,
        }),
        relate: (newId, previousId) =>
            relateRedmineIssues(config.public.redmineUrl as string, redmineHeaders, newId, previousId),
    });

    return {
        success: results.every(r => r.status !== 'error'),
        totalProcessed: versions.length,
        results,
    };
});

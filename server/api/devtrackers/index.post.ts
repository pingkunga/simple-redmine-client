import axios from "axios"
import useRedmineAPI from "~/composables/useRedmineAPI"
import { renderDevTrackerPayload, pickTemplateFiles, containsPlaceholderToken, readDevTrackerFile } from "~~/server/utils/devTrackerTemplateMapper"
import { assertTrackerSupported, resolveTrackerType, type SupportTracker } from "~~/server/utils/projectConfig"

type ResolvedTracker = { entry: SupportTracker | undefined, targetTrackerId: number }

export default defineEventHandler(async (event) => {
    //$URI = "{{baseUrl}}/issues.json"

    //=================================
    const validateAssigneeBelongToProject = (pDevTrackerRequest: DevTrackerRequest) => {
        if (pDevTrackerRequest.project.id !== pDevTrackerRequest.assignTo.projectId) {
            throw createError({
                statusCode: 400,
                message: `Assignee ${pDevTrackerRequest.assignTo.name} does not belong to the project ${pDevTrackerRequest.project.name}`,
                statusMessage: `Assignee ${pDevTrackerRequest.assignTo.name} does not belong to the project ${pDevTrackerRequest.project.name}`,
            })
        }
    }

    const validateVersionBelongToProject = (pDevTrackerRequest: DevTrackerRequest) => {
        if (!pDevTrackerRequest.targetVerion) {
            return true;
        }

        const {versionShareType } = useRedmineAPI()
        if ((pDevTrackerRequest.targetVerion.sharing === versionShareType.DESCENDANTS)
         || (pDevTrackerRequest.targetVerion.sharing === versionShareType.HIERARCHY)
         || (pDevTrackerRequest.targetVerion.sharing === versionShareType.TREE))
        {
            return true;
        }
        
        if (pDevTrackerRequest.project.id !== pDevTrackerRequest.targetVerion.projectid) {
            throw createError({
                statusCode: 400,
                message: `Version ${pDevTrackerRequest.targetVerion.name} does not belong to the project ${pDevTrackerRequest.project.name}`,
                statusMessage: `Version ${pDevTrackerRequest.targetVerion.name} does not belong to the project ${pDevTrackerRequest.project.name}`,
            })
        }
    }

    const validateVersionRequired = (pDevTrackerRequest: DevTrackerRequest): Version => {
        const targetVersion = pDevTrackerRequest.targetVerion
        if (!targetVersion?.id) {
            throw createError({
                statusCode: 400,
                message: 'Version is required',
                statusMessage: 'Version is required',
            })
        }

        return targetVersion
    }


    const createProgramSpec = async (pDevTrackerRequest: DevTrackerRequest, pTracker: ResolvedTracker) => {
        try {
            //validate project id
            validateAssigneeBelongToProject(pDevTrackerRequest);
            const targetVersion = validateVersionRequired(pDevTrackerRequest);
            validateVersionBelongToProject(pDevTrackerRequest);

            const files = pickTemplateFiles(pTracker.entry, { template: 'ProgramSpecTemplate.textile', payload: 'TemplateReq_ProgramSpec.json' })
            const description = await readTemplate(files.template);
            const updatedDescription = description.split("[BNZSELECTVERSION]").join(targetVersion.name);

            const today = new Date().toISOString().split('T')[0] ?? ''
            const body = await renderDevTrackerPayload(files.payload, {
                '[BNZPROJECTID]': String(pDevTrackerRequest.project.id),
                '[BNZTRACKERID]': String(pTracker.targetTrackerId),
                '[BNZASSIGNEDTOID]': String(pDevTrackerRequest.assignTo.id),
                '[BNZFIXEDVERSIONID]': String(targetVersion.id),
                '[BNZTARGETVERSION]': targetVersion.name,
                '[BNZSUBJECT]': pDevTrackerRequest.subject,
                '[BNZDESCRIPTION]': updatedDescription,
                '[BNZSTARTDATE]': today,
                '[BNZDUEDATE]': today,
                '[BNZIMPACTNOTE]': "Impact Note\n- รบกวนสอบถาม " + pDevTrackerRequest.assignTo.name,
            })

            console.log("Request body:", body);

            const response = await axios.post(url, body, { headers })
            const issueId = response.data.issue.id
            console.log("Issue created with ID:", issueId);

            const updatedDescriptionWithId = await UpdateDescRedmineId(response.data.issue.description, issueId)
            console.log("Updated description with Redmine ID:", updatedDescriptionWithId);

            return issueId

        } catch (error) {
            console.error('Error adding issue:', error)
            throw error
        }
    }

    const createFeature = async (pDevTrackerRequest: DevTrackerRequest, pTracker: ResolvedTracker) => {
        try {
            validateAssigneeBelongToProject(pDevTrackerRequest);
            const targetVersion = validateVersionRequired(pDevTrackerRequest);
            validateVersionBelongToProject(pDevTrackerRequest);

            const files = pickTemplateFiles(pTracker.entry, { template: 'FeatureTemplate.textile', payload: 'TemplateReq_Feature.json' })
            const description = await readTemplate(files.template);
            const updatedDescription = description
                .split("[BNZSELECTVERSION]").join(targetVersion.name)
                .split("[BNZIMPACTNOTE]").join("Impact Note\n- รบกวนสอบถาม " + pDevTrackerRequest.assignTo.name);

            const today = new Date().toISOString().split('T')[0] ?? ''
            const body = await renderDevTrackerPayload(files.payload, {
                '[BNZPROJECTID]': String(pDevTrackerRequest.project.id),
                '[BNZTRACKERID]': String(pTracker.targetTrackerId),
                '[BNZASSIGNEDTOID]': String(pDevTrackerRequest.assignTo.id),
                '[BNZFIXEDVERSIONID]': String(targetVersion.id),
                '[BNZSUBJECT]': pDevTrackerRequest.subject,
                '[BNZDESCRIPTION]': updatedDescription,
                '[BNZSTARTDATE]': today,
                '[BNZDUEDATE]': today,
                '[BNZIMPACTNOTE]': "Impact Note\n- รบกวนสอบถาม " + pDevTrackerRequest.assignTo.name,
            })

            console.log("Request body:", body);

            const response = await axios.post(url, body, { headers })
            const issueId = response.data.issue.id
            console.log("Issue created with ID:", issueId);

            const updatedDescriptionWithId = await UpdateDescRedmineId(response.data.issue.description, issueId)
            console.log("Updated description with Redmine ID:", updatedDescriptionWithId);

            return issueId
        } catch (error) {
            console.error('Error adding feature issue:', error)
            throw error
        }
    }

    const createDefectSpec = async (pDevTrackerRequest: DevTrackerRequest, pTracker: ResolvedTracker) => {
        try {
            //validate project id
            validateAssigneeBelongToProject(pDevTrackerRequest);
            const targetVersion = validateVersionRequired(pDevTrackerRequest);
            validateVersionBelongToProject(pDevTrackerRequest);

            const files = pickTemplateFiles(pTracker.entry, { template: 'DefectTemplate.textile', payload: 'TemplateReq_Defect.json' })
            const description = await readTemplate(files.template);
            const updatedDescription = description.split("[BNZSELECTVERSION]").join(targetVersion.name);

            //18 = Severity
            //14 = Found Phase
            //13 = Original Phase
            //44 = Developer's Comment
            const today = new Date().toISOString().split('T')[0] ?? ''
            const body = await renderDevTrackerPayload(files.payload, {
                '[BNZPROJECTID]': String(pDevTrackerRequest.project.id),
                '[BNZTRACKERID]': String(pTracker.targetTrackerId),
                '[BNZASSIGNEDTOID]': String(pDevTrackerRequest.assignTo.id),
                '[BNZFIXEDVERSIONID]': String(targetVersion.id),
                '[BNZSUBJECT]': pDevTrackerRequest.subject,
                '[BNZDESCRIPTION]': updatedDescription,
                '[BNZSTARTDATE]': today,
                '[BNZDUEDATE]': today,
                '[BNZIMPACTNOTE]': "Impact Note\n- รบกวนสอบถาม " + pDevTrackerRequest.assignTo.name,
            })

            console.log("Request body:", body);

            const response = await axios.post(url, body, { headers })
            const issueId = response.data.issue.id
            console.log("Issue created with ID:", issueId);

            const updatedDescriptionWithId = await UpdateDescRedmineId(response.data.issue.description, issueId)
            console.log("Updated description with Redmine ID:", updatedDescriptionWithId);

            return issueId

        } catch (error) {
            console.error('Error adding issue:', error)
            throw error
        }
    }

    const createChangeRequest = async (pDevTrackerRequest: DevTrackerRequest, pTracker: ResolvedTracker) => {
        try {
            validateAssigneeBelongToProject(pDevTrackerRequest);
            if (pDevTrackerRequest.targetVerion?.id) {
                validateVersionBelongToProject(pDevTrackerRequest);
            }

            const files = pickTemplateFiles(pTracker.entry, { template: 'ChangeRequestTemplate.textile', payload: 'TemplateReq_ChangeRequest.json' })
            const description = await readTemplate(files.template);
            const updatedDescription = description
                .split("[BNZSELECTVERSION]")
                .join(pDevTrackerRequest.targetVerion?.name ?? "-");

            const today = new Date().toISOString().split('T')[0] ?? ''
            const body = await renderDevTrackerPayload(files.payload, {
                '[BNZPROJECTID]': String(pDevTrackerRequest.project.id),
                '[BNZTRACKERID]': String(pTracker.targetTrackerId),
                '[BNZASSIGNEDTOID]': String(pDevTrackerRequest.assignTo.id),
                '[BNZFIXEDVERSIONID]': String(pDevTrackerRequest.targetVerion?.id ?? ''),
                '[BNZSUBJECT]': pDevTrackerRequest.subject,
                '[BNZDESCRIPTION]': updatedDescription,
                '[BNZSTARTDATE]': today,
                '[BNZDUEDATE]': today,
                '[BNZIMPACTNOTE]': "Impact Note\n- รบกวนสอบถาม " + pDevTrackerRequest.assignTo.name,
            })

            console.log("Request body:", body);

            const response = await axios.post(url, body, { headers })
            const issueId = response.data.issue.id
            console.log("Issue created with ID:", issueId);

            const updatedDescriptionWithId = await UpdateDescRedmineId(response.data.issue.description, issueId)
            console.log("Updated description with Redmine ID:", updatedDescriptionWithId);

            return issueId

        } catch (error) {
            console.error('Error adding issue:', error)
            throw error
        }
    }

    const UpdateDescRedmineId = async (description: string, redmineId: string) => {
        const updatedDescription = description.split("[BNZGENREDMINEID]").join(redmineId)
        const body = {
            issue: {
                description: updatedDescription,
            }
        };

        const updateResponse = await axios.put(`${baseUpdateUrl}${redmineId}.json`, body, { headers })
        if (updateResponse.status !== 204) {
            throw createError({
                statusCode: 500,
                message: `Update Redmine Id ${redmineId} failed`,
                statusMessage: `Update Redmine Id ${redmineId} failed`,
            })
        }
        console.log("UpdateDescRedmineId Completed", updateResponse.status)
        return updatedDescription
    }
    
    const readTemplate = (pFileName: string): Promise<string> => readDevTrackerFile(pFileName)
    //=================================

    const {createBaseRedmineHeader, TRACKER} = useRedmineAPI()
    const config = useRuntimeConfig(event)

    const url = `${config.public.redmineUrl}/issues.json`
    const baseUpdateUrl = `${config.public.redmineUrl}/issues/`

    const req = getRequestHeaders(event)
    const headers = createBaseRedmineHeader(req)

    const body = await readBody(event)
    const devTrackerRequest : DevTrackerRequest = body.DevTrackerRequest

    console.log("devTrackerRequest", devTrackerRequest)

    // tracker_id from the client is the app-level type id (SupportTracker.json "id").
    // Redmine only ever receives the configured targetTrackerId; handlers are chosen by that real tracker.
    try {
        assertTrackerSupported(devTrackerRequest.tracker_id)
    } catch (error) {
        throw createError({
            statusCode: 400,
            message: (error as Error).message,
            statusMessage: (error as Error).message,
        })
    }
    const tracker: ResolvedTracker = resolveTrackerType(devTrackerRequest.tracker_id)

    if (containsPlaceholderToken(devTrackerRequest.subject ?? '')) {
        throw createError({
            statusCode: 400,
            message: 'Subject must not contain [BNZ...] placeholder tokens',
            statusMessage: 'Subject must not contain [BNZ...] placeholder tokens',
        })
    }

    if (tracker.targetTrackerId === TRACKER.PROGRAM_SPEC) {
        return await createProgramSpec(devTrackerRequest, tracker)
    }
    else if (tracker.targetTrackerId === TRACKER.FEATURE) {
        return await createFeature(devTrackerRequest, tracker)
    }
    else if (tracker.targetTrackerId === TRACKER.DEFECT) {
        return await createDefectSpec(devTrackerRequest, tracker)
    }
    else if (tracker.targetTrackerId === TRACKER.CHANGE_REQUEST) {
        return await createChangeRequest(devTrackerRequest, tracker)
    }
    else {
        throw createError({
            statusCode: 500,
            message: `Tracker ${devTrackerRequest.tracker_id} is not supported`,
            statusMessage: `Tracker ${devTrackerRequest.tracker_id} is not supported`,
        })
    }
})
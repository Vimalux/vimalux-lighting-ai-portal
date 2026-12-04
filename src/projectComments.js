export async function loadProjectComments(client, projectId) {
  const result = await client.from('project_comments').select('id,comment_text,created_at,author_id')
    .eq('project_id', projectId).order('created_at', { ascending: false }).limit(100);
  if (result.error) throw result.error;
  return result.data || [];
}

export async function addProjectComment(client, projectId, userId, text, language) {
  const comment = String(text || '').trim();
  if (!projectId || !userId || !comment) throw new Error('Project, user and comment are required');
  const result = await client.from('project_comments').insert({project_id: projectId, author_id: userId, comment_text: comment, language});
  if (result.error) throw result.error;
  // Audit failure must not make a saved comment appear failed and cause a duplicate retry.
  const activity = await client.from('project_activity').insert({project_id:projectId,user_id:userId,action:'comment_added',details:{module:'intelligence'}});
  return { saved: true, activityRecorded: !activity.error };
}

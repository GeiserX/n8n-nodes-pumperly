import type { Icon, ICredentialTestRequest, ICredentialType, INodeProperties } from 'n8n-workflow';

export class PumperlyApi implements ICredentialType {
	name = 'pumperlyApi';
	displayName = 'Pumperly API';
	documentationUrl = 'https://github.com/GeiserX/n8n-nodes-pumperly';
	icon: Icon = 'file:../nodes/Pumperly/pumperly.svg';

	properties: INodeProperties[] = [
		{
			displayName: 'URL',
			name: 'url',
			type: 'string',
			default: 'https://pumperly.com',
			placeholder: 'https://pumperly.com',
			hint: 'Self-hosted instance URL or https://pumperly.com',
			required: true,
		},
	];

	// The Pumperly API is public: the credential only stores the instance URL,
	// so it defines no authenticate block.
	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.url}}',
			url: '/api/config',
			method: 'GET',
		},
	};
}

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

const InstallAppButton = () => {
    const { t } = useTranslation()
    const [deferredPrompt, setDeferredPrompt] = useState(null)

    useEffect(() => {
        const onBeforeInstall = (event) => {
            event.preventDefault()
            setDeferredPrompt(event)
        }
        const onInstalled = () => setDeferredPrompt(null)
        window.addEventListener('beforeinstallprompt', onBeforeInstall)
        window.addEventListener('appinstalled', onInstalled)
        return () => {
            window.removeEventListener('beforeinstallprompt', onBeforeInstall)
            window.removeEventListener('appinstalled', onInstalled)
        }
    }, [])

    if (!deferredPrompt) return null

    const install = async () => {
        deferredPrompt.prompt()
        const choice = await deferredPrompt.userChoice
        if (choice?.outcome === 'accepted') setDeferredPrompt(null)
    }

    return (
        <button type="button" className="install-app-btn" onClick={install}>
            {t('install_app')}
        </button>
    )
}

export default InstallAppButton

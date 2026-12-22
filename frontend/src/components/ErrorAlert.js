import { useState, useEffect } from 'react'
import { connect } from 'react-redux'
import '../scss/Bm.scss'
import { clearErrors } from '../actions/errorActions'
import PropTypes from 'prop-types'
import Alert from '@mui/material/Alert'
import IconButton from '@mui/material/IconButton'
import Collapse from '@mui/material/Collapse'
import CloseIcon from '@mui/icons-material/Close'
import { useTranslation } from 'react-i18next'

const ErrorAlert = ({ err, clearErrors, data }) => {
    const [open, setOpen] = useState(false)
    const [errmsg, setErrmsg] = useState('')
    const { t } = useTranslation()
    const handleAlert = () => {
        setOpen(false)
        setTimeout(() => {
            setErrmsg('')
            clearErrors()
        }, 200)
    }


    useEffect(() => {
        if (!err.status && !err.id) return
        setOpen(true)
        const detail = (v) =>
            typeof v === 'string' ? v : v?.detail || ''
        let m = ''
        if (err.status === 500) m = t('Server error')
        if (err.status === 504 || err.status === 422) m = detail(err.msg)
        if (err.id === 'ADD_BM_ERROR') m = t('Url error')
        if (err.id === 'GET_BM_ERROR')
            m =
                err.status === 0
                    ? detail(err.msg)
                    : t('No bookmarks found')
        if (err.id === 'LOGIN_ERROR') {
            const d = detail(err.msg)
            m = d ? t(d) : ''
        }
        if (err.id === 'CATEGORY_ERROR') m = t('Category already exists')
        if (err.id === 'DEL_CATEGORY_ERROR') m = detail(err.msg)
        if (err.id === 'SIGNUP_ERROR') {
            if (err.msg?.email) m = err.msg.email[0]
            if (err.msg?.password) m = err.msg.password[0]
            if (err.msg?.password2) m = err.msg.password2[0]
        }
        if (err.id === 'FILTER_ERROR') m = detail(err.msg)
        if (err.id === 'CATEGORY_NAME_ERROR') m = t('Category name required')
        if (err.id === 'CATEGORY_NAME_TYPE_ERROR')
            m = t("Category name cant't be category")
        if (err.id === 'VERIFY_EMAIL_ERROR')
            m = t('Please provide correct email')
        if (err.id === 'DEL_USER_ERROR') m = detail(err.msg)
        if (err.id === 'LOGIN_FAIL') m = detail(err.msg) || t('Login failed')
        if (err.id === 'USER_NOT_ACTIVE')
            m = detail(err.msg) || t('User not active')
        if (err.id === 'RELATED_VIDEOS_ERROR') m = detail(err.msg)
        if (!m) m = detail(err.msg) || (err.status ? t('Server error') : '')
        if (m) setErrmsg(m)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data.bm, err.id, err.msg, err.status])

    // console.log(err);

    return (
        <>
            <Collapse in={open}>
                <Alert
                    className="error-alert"
                    variant="filled"
                    severity="error"
                    action={
                        <IconButton
                            aria-label="close"
                            color="inherit"
                            size="small"
                            onClick={handleAlert}
                        >
                            <CloseIcon fontSize="inherit" />
                        </IconButton>
                    }
                >
                    {errmsg}
                </Alert>
            </Collapse>
        </>
    )
}
const mapStateToProps = (state) => ({
    err: state.error,
    data: state.bm,
})

ErrorAlert.propTypes = {
    err: PropTypes.object.isRequired,
    clearErrors: PropTypes.func.isRequired,
}

export default connect(mapStateToProps, { clearErrors })(ErrorAlert)

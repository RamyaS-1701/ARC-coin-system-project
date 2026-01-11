import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './TeacherLogin.css';

const TeacherLogin = () => {
  const [studentId, setStudentId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleLogin = (e) => {
    e.preventDefault();

    if (studentId.trim() && password.trim()) {
      // on successful login navigate to the teacher profile page
      navigate(`/teacher/${studentId}`);
    } else {
      setError('Please enter Teacher ID and Password.');
    }
  };

  return (
    <div className="login-container">
      <div className="left-panel">
        <img
          src="data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAkGBwgHBgkIBwgKCgkLDRYPDQwMDRsUFRAWIB0iIiAdHx8kKDQsJCYxJx8fLT0tMTU3Ojo6Iys/RD84QzQ5OjcBCgoKDQwNGg8PGjclHyU3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3N//AABEIAJQAugMBIgACEQEDEQH/xAAcAAABBAMBAAAAAAAAAAAAAAAABAUGBwECAwj/xABMEAABAwMCAwUEBgQKBwkAAAABAgMEAAUREiEGMUETIlFhcQcUgZEVIzJCUqGxwdHhFjM1Q1VWYnKS8BckJXSCovEmU2Rzg7K0w9L/xAAaAQADAQEBAQAAAAAAAAAAAAAAAQMCBAUG/8QAJxEAAwACAgEEAgEFAAAAAAAAAAECAxESITEEEyJBBWFRFDKBocH/2gAMAwEAAhEDEQA/ALxooooAKxnes1X/ALWL/eLG3axZH0tOSpHYq1JBG4OPTfFAE/zRmqDXxzxShakK4ktgUlRSQWjsRWRx3xP/AFktn+A/sp8WY5ovOdNYgRHZUtwNstJKlKPSqE4v4rkcWvuPPOORrFHVhLaThTx6ADqTz35DeuN44kvN8hiFdeIYBilQUvschRA8sb+lNKID94ShUcojwGu4wlatz4nYbqPU1qZ+6M1TfgbZs1yYUJSAzHb/AIthB7iPPHU/2jvWWrZPdaS41CfWgjZSUEprrcLNKgoLh0usjbtGzkJ9fCn2wqI4GvekqTjUU4PLYVbJlUQnHfZOY5VqiMSYsiMrTJYcaJ5BaCM/Ot3YExlgPvRXktHGFlBwc+dSXV757PVOTFKUtl0hlaueQrYZ/KlvCjzFwsSbJMP8a0tSFE741qG3pgGp16qlDrXh6Y5xJvz9ELRDkrYMhEdxTCebgT3R610at016P7y3FdUwPvpTttzx+2lEhl6Db5sKQVJUiagLA5HuL3/Qae+KrdMiGFdbao+7Mxm0tlH81jy8Dmt1naaX8iWMi7a34UkLaUpl9s8xzHl+6n2yXWTCm/S1kPYzGt5EQHCHU/iSP0jpmkKosi+XOXIht4aW4pxS1bJQCc86Uq4flxCJMaU2p1oawEgpUPTI3rVuH038hSqL/wCEOJonFFobmRTpcAw60eaFdRT9mvNdlvky3OqnWO4RYD8lOJDDuyQsfeQPA8/Lenf+HPFf9Y7X8v3VzcWi/Mv3NBPpVBfw44r/AKx2z/Pwp54N4s4lmcYW+3XK4syIz6C5llPdWn1pNNDVJly0VhNZoRoKKKKACiiigAqs/bWn6qwL8J6asyqs9s8xiS9aLWwormJkB5SEn7CBjc/I0LyKvBT1w2nyh4PLH/MaT05JiG63uQ3HdQlC3HFhahlOM7fPIrj9GTffEwVR1pkLOkBX2fXPh513LJK8s5HDbEZA67VMOGpLcmChlJ+tj5CkciUk7EfP50ml8KkttqivBJSj6wPEgKV4pOOVNsODcoN4jhEZ5LoWO8EkpKeuSNsYqN3GSOn4KSqhhdzdo3Zxpst95kag24VnDg2znx9Dyp74cdEfgy8PKbS6EEktrGQrAGxpbcozcxmTHUoaF6ig/hUNwaj9uvcWHZJVsXEfWJQPaOh0AjIx3RjyqNJ5MalL7RvqL2O3GaO2sttl2/u23b6lGAlBPI4+YqOtTHbf9FSo5GtpKyN9lDtFZHoRSu3X5EeySLVLjLfZcUSgpcCSgH4dDvTfMkQ3okZmOzIQtlKk63FpOvJ1HOB4k4qmLG0vbpdb/wBGKpP5S+yVcbCNKtEO5xCf9bfbBPjhC+fmM4rlwzxE5bpCbPcxqaSsNIcIyU56EdRUbNxWu0ItzoKkIkh9BH3e6QR+dLZN1t0y4InyIMhL6FJIbacT2bhTyKs7g7DOPCp/0+sft0t+df8ADby/LkmbXCNJhcUSYdmU4hSV5bS2rAQFJBPlgZP5U9pX9EWptyZIU8tkHvKJUXFkk6Rncj9W9cLSpT7DtyeIMma4pbivIbBI8qR8UxZsmeyGWXXWA0A3oQVBJ65x1zR5pTX0N/HbI2dyT4nOKxUotPDJDwVc+zI095lJJUPPbHIA9edNNxssyA822UF/tB3FNJKgemD4Guqc2PetkHFJbG6p97OxnjiwnwgH9JqI3C0vwIjLz6k6nFFKm079nsCN+ud/SpTwPMYgcW8Py5StEdcLsQ593XnlmsZqVTtfs1jTT7PQQrNaoUCkEHYjIrauY6QooooAKDRWDyoAbeIrszZbNKuMhWlDLZUM9T0Fec7xcpL/AG02UT7/AHPvrJ/m2M7JHgT+j1qyvbHPMqVbLAlZSh1fayDnYIG5J+AJ+FU/PlGbMdkYwlau4n8KRsB8qrhjdbZHLWuh34ODarg8lw4Km8D0yM1LWnHSdKlI7RKsEAlJ+Y2NQfhyO/IvMQR0qOhwKWQeSAe8PiNsdamjQW0rvOpx17+M+vWpep1zfZvDvjs1mIKkhacpUtPeIxlKt/kcYrk0p5DIa94dXtuVHdXypbIjNCMHkyVOKUQSEjPPy5ikEgqZRlDD0hR5IbTpz6lXL86lFKlpFKWuzeSy8mGXWXWUKWk5ddUQlpPUnbn5VX6khK1JSrUAcBXj5053y4zpLgiy2THbR3gwB+Z8aa07jPhzrv8AT43K2zly0m9IK3Sy4tC1obWpKACpQScJB5E0pZtyiyJEx5EVhX2VLBKl/wB1PM+uwp3iv22BHjwVqlKTOSFuuHQgBC8pQSN+WNfPrW7y68GFG/JHNqDypzctja33I8SXl9CilUeQjs15BxsclJ/Km5aFNrUhxKkLScKSoYINbm1XgTTXkmHC7DjsBtCZLTre5BAVrZUdyk7Yx50vClJBShZIHPB2qD2+VJhSkuwye2UNGAnOoHpjrUxhuSXgEy4K4zmOaVBSD8M5H51xZsbintnTjpOdHWEyEudm46txBVqUXVZwOtLXFqQAVFKQE40kFXyHIViDHYdUpLzqkJA2IGkH51h3f6tt9JA2JKtOoDltXI6Troul0MnFpAtjQcVl1TqScnPQ8vhio/bnkLSqDKXhh9QKVk/xLnRY8uh8qc+LorwciyM62Q3oyDslWok/Pb5VHD128t69DBKeLS7OXNyWTs9AeyviR2521y2XE4uMA9mvUd1p6H0qeCvOvCd6Xbr/AGe76jpeUYcv+8MYJ9UkfEGvRKSCARyIzUGtMrNbRtRRRSNBWFcqzWDyoAoH2jS1P8V8QPKJKWIwioHgVnBx54BqBHG5BqacfAi9cSAnB99ZPw79RRVumdiHRHUUlOtJSQcjxxnPSurA1M7ZzZE+RL+H4/0XZIkx1YbEpzW7nOcD7AyOnXw3p4GktISUhOgpTqKQrbwG2fLPlSWOxIciw3PeWVRGmE6WQncApH5+dKGlK0doCRjVukfZON/VOR8dq8DJdVmdb+z6fHixz6WV09IRBClnupKgeWBkVumM5qOQjb7XfScDxNZd7YIBWvWg9UHI+NPnCsK33wzIKXlsToiU5UAFZSoeB588GvRe9dHhdEXukFifELASVOoSVNOkcj4DyOKicBptqOqfJSHG21aWmlcnHPP+yOZ8eVWvcuDeIlxFNWm6299IUpBCmezOnAGMjODz386g154P4gZajIatbz0RhkaXWe+FE95Stt+Zx6Cr+nrri35I5Z+0hgYQ7drmgSV61OH6xZPJI3PoMZqRXiJA7R1c1nShZSguoyC2eWSfDZO2NgU+NMLKFw7dLdWkoedX7oBjdH3l7eP2R8TUkQlUmM084yHWZTCFuIQNWgqHe+HM9PHPg877TT6FjXlMbr7b3XDGASguOpOXs4LikDkANyTgH9eKQJzcmlsPAG4MA9mvbU6gc0K8SOh8sU9XFgC1KhB1faoHbR9SgFEJB1ctx3NtwM4FNti4a4huBZlWe3PLSCFNvEaW8jzPStYq3G2/Bm529IXcKRG2oomuNFbjuQg/hSOo86elM7akLbKCftEgYPhg09WTge/tOSEtXKJEglxehjQXFNqP5YB+YxTne7Nb+GbFIuV1krllr7PdS2CsnHIVy3VOto6JSSIitlxO6k/EYI/Kt8hppLiUlwqKU6CdIG/PPU7cvyrVLa0ur7JWkA/bzgYPKsvlfuy1tuFS2xurBKcZB2HRW/yzUfUb4Hf+OSrOk0CIYuTy4BkHsi0rtUoRhPPKT5HfPlVdqQpClNuDC0kpVjoRsasUdu4tL0aU3HUzkZ06hjp18MbVD5tvkyrpLU2Ed99QSpSgjWrO+BVPxuTXKW+h/msS3NycYq82aeDkllxqQk+ByUn8iK9NcOvGRYoDpOSphG/jtXmRhKkWq7JwM6W29vxFf7jXpjhdstcO21B+7HR+iunL/eeVi8DrRRRWCoVhXKs1gjIoAo/2n25TXF05CR/KULU0D951s6gPj3h8qryNcJkdKBHkuNpBykJVsKvX2vWd6VZWrrCSTKtrgeTpG5SOdUhdmUJeRKjAGNL+sax9w/eSfQ/lirYWnPFkMiae0TO3TluqdYjqSFx3lNLbPJKckJOPDTt8K6vSStXdGRjRk5JI+JqHNTW0T03JqWph0nU60G1EqO2QOhCvMjHhT7brxCuMpMdtqU24vUdBSkpAAz9rOeXlXPfp5l70Xj1FceKY4MOaHUKHIKGQRzrW1KTw1xQxeIylBjtizObKiRoWcFQJ/tYNdezWtaQhhSU528/M1rfopTbbo4pt0fUOkKOMcjj41nn8tL7BrotuU0xGZ94joQk5yVI21Aj86zBMr6PZW0WT9UnSkgjfGw61FOAb83eeDEsy30pkxSIzhUTufuE+o/Qaf7e1EehNJkIVqSoqKkhWOZxyqd/HJopLVTsrD2h2V2Ne30qaSgXRn3ltKeQkN8wPVJP5eFR8KcbsjbutTajAT2BSogkDTqB8gdxnxPjVs+0KEi9cNOSoB7SXbHPeGgkbnSO8n4p/VVMzJDjUp5mP2jrE2Okx2wdsLI0beuU/CuqPnrRz18WbWeC/MShhon3q5viK0rOSG8guEfID4GvQltgtxmfc2VuIZjaWmktqICUhCf3/ADqtPZjbG1XuXdFJKodnaMRkpGdbpHfWPz+dTWdJW6+XoUh1lDgBUFEDJxjO3lipeqzKWUwxvsfYrQbkPIBVhWlR1Kzv1/RVc+1F8Xe7x7QVqTCgpD0rScFbqs6E/BIUfiKl0S6Jt8GZKnFa22W1OOPqPdwkcv8APWqqsEh68puM95Djjsictw4UO6ClGBv4Usdbx80ayaVcWLHNDTDLLQ0sttJCE5zzGevrWiDpWlQAOk5TnO1KZDDqHwUtHSEpGCQeSabrtPj2wNLeYkEulWEt4xtj8RHj50LVLWgVVD5J6Fk+Z7swZTysMpTkJOMk/hz5n8qh1znzDIW2ZLyUlDZKUqwndCSdvMkn410uc+LdFNrcffjtNJx7sG9Z8yk8snzxjzFISF3K49mykILqghAByEgDA38gN/SurBhmO2iGXNdvtjpZoDksW23gEuXCb2pA6to7oz5ElXyr00w2llltpAwlCQkDyAxVQ+ye0puN/kXhKR7lBQI0X+1jmR/nqauKpU90axrSM0UUUjYUUUUAcpDLb7DjTyQptaSlST1BqgOMeG/4OXZ23yNQtUxfaRnsbMudPnyPl6V6EqtPbj/JFs/3sfqpz00ZpbRSL7S477jLow42opUPMUtsUxqBcPeHw4R2akjsxuCds/LNc73/ACxN/wDPX+mkeNq7kuUaf2cifFkzTxRacJ1MylqHMnfP5+tRaVPkvrezJf7NxSjoUs40k8sVrChOzXChvQkAZUpZxgenM+grpc7e5bn9DqgpOB38Y5jkemfiedRjHhi9Lz+ylVdoV8O8R3LhuQ69a1tAvBIcQ83rSsDlkbeNT+1+0lj6P7e5WgLy6pLxiq3aJ3BAO+Dv6VVNKIUkxXFK0hxpadLrSuTifD9YPQ1vLgmvloUZKnwXpZuPOEZMYRkT/d0kaS3LSUE555J51V95Zh2e4S2kPtuKgrW5bylQPatuboxjnpUVH50wvW4rR29uJkxvADvtnwUnn8RsafeFobTvDt3WqE0840FFpSkDIOjcD051zVM4p5b6Kpu3rRYHDfEHDHBvDMWA/c2XJKU630MHtSXFbkHHXpz6UiPtMtj00ptNl2wVvSX9KAhA66dz8Nt6qmHAfkgFpsJaCcqdX3EIHiVGusmQy1HMOCdbZVl55QwXSOWB0SOgqlYIp68mfdpDvfuN71e4Llufeaat6iP9XaaAyAcjUo5J3HxqPtvvNAhl1aAdyEqIyfhWld4cVyU53B9Wkp7RZIASCfMjfnt5V0cYiNfRHk6okkDiWExb4zUmI+6622ELd27ygOec03cQXeNc4zKGG3kqbdKu/jASRuPmBXaY03boMhgtM6A5gtOkKL46K1A5Cv8AhGOVR7rXLgxw3zSLZKpLTZin60W2Q6tiHDSpVwuQ0J0/zLJ+0fVQ/L1phqy/ZgQOOYIPW1p/RVvUNqTGNdlucMWRiwWaPb4oADae8fxK6k060J5VmuQ6gooooAKKKKACqy9uZ/2Vax/4r9lWbTBxdwrC4qjx489x1DbKysdmrGTR4E1tHny62e5PXOU61BeW2t1SkqAGCCaS/Qd1/o9//l/bVxn2NcOE5Lkon+/R/oZ4a/FJ/wAQq69Q10R9op36HurP1pgPAI7xOAdh5Z3G3Kl302mY0EurKXXBqfcdGpChpKVBIHPVqGE4GCM1Y929kEGNDMiwPPt3FrC2StXUelVhcoS3lvLEcsT2CffImMeriR4eOOXOsvhlfyHpx4N5FnbddWIP1LidIVGeVnStWcNhf4sbkb48aZ1pU3pUtJSCopCuhIONj++lEGauI42cFbaErCUE406xhRB6Hzpwt95Qy4224VMRytKVtpBKEsoSdKMc91faOM7k1tPLj/aMvhX6GdpxbKwtlam1j7yCRTi1f7uy2pDc5wJV9rKEnPTwrOuPIlyVaYWtLX1DalBttatQzuQnkCdjjOK2u30UhlCbeErcUoqJHeAAVjGc7DbbbcU3kmmlUi4NdpiCTNkyyPepDjgHIKOw+FcGwVqCUjWoqCcDc5JwN/GnxuVblsqT2MJpSmG1A4ONeSFp5K8jjGawq8NoUsoU44haEoEYoT2SNsEjO/MAgYHXO9Hu14mQ4T5bNGeH5aW3HJrTiAhJKW0kJKzySAo5SMnI9dsb1vMEKCkoQlxC3mE9pFcSFpUd8as/ZI6+u2MkUhlXaZMGlbhAWgocKVY7UEYVq8c8+WMk1rAhJW2qRIV2EJo6SsD7R/AgdT+gb1nhdfLI/wDA+UrqEbiJcbq6uUiKXeSSpACUpwMADJ5AY/61n6Du39Huf40f/qpxwfwEvi5AnXVpUS2Np0w2EbEDx/f151Kf9DHD3/eyv8Qpe9x6Q/bddlP/AEHdTzgOD1Wj9tTj2bpU1x/AadGlxNtCVpyCUqHMbVKf9DHDnV2Uf+Ifsp34b9nNo4curdwguyC6hKkgLVkEGs3l5o1ONpkzFZrArNTKhRRRQAUUUUAFFFFABRRRQBg8qhXHPAzV/CZ9uc90uzO7bqdgvyVU2rBGaAPMV1ta25y401pFuuYOFNL7rL/9pB+76HamaRFfiO9lJaW2vwUMZ9PGvUV+4etl/jFi6RW3RjuqI7yfQ1WN79mN4tyF/QUpudE5iHMSFADwGeXwxVozOemQvF/BUxrFP021palCJcrc/aZa9m9SstLPTPhv50yutrZdW24kpdQcKR1Brpi1RGpaNP1UJBUtKQCVKOEpAyT8OtOcO3NBDCpDL770g5YiMYClp/ET0Hh1qaWLgLiS4gdnFZsUVY7yub6h4auYqd5kjU42yFN29EZSDcQsuK/i4TJHarPgfwj86srg32eybk8zcuJG0sRmse7wGxhIHnU04V4Cs3Dp7ZtkSJnV90ZOfKpWBtXNWSq8nRONI5tNIZaS00hKEJGEpSMACutYrNZNhRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRSC9XRizW16fKCyy0AVBCcnc42Hxrg3fWhAlzpsWXBjxUFxxUpsJ7oGSRgnkKNAO1YpltPESbmh4pttyjltpLyQ/H09qg5xpOcZ25Eg1ztnFDVyuLkBq3XFt1lYQ+XGQEsko1jUdXUEfMUaFsxxjwzF4ntTkSQNLoBLTmN0qqhLrGTbrgYd9ZcXcYmEISkbSk/c1HpvtnqNqu9XHdtSJDyolzESO+th6WmIpTSFIUUqyRnYEc8U4zLFaL1Mg3V6O0+6wNbDgwQQeRprcia2RX2a8GuQv9vXsa7lIGUJI2ZSeg+FWIBUevPFcKzyXmHI02QYzQdkrjRytLCDnBUfgdhnaltzv0O3Qo8pfaPCUpKI7bCCtbylDICR6ZPkBS0/I1pDrRTPD4jt8m2Srgta4zUMrEpEhBQtgpGVBQ9N9s56VxsvFEO7zPdEMyoshTIfablsFsvNZxrTnmOW3MZG1PQ9j9RTW1eWnLy9auwkNvtt9olbjeEOJ2GUnO+5xTpSAKKKKACiiigAooooAKKKKACiiigAooooAjPtGGrg24jJGQgZHMd8Uth2KMzElxH3pUxiSClxEt0uZSRgjfpWaK19GX5GDhlb9r4vl8ONyn37c1CQ+ymQrWto6tOkK5lPrk+dLuFx/wBquL/99Y/+M3RRToEIuCUj+DN5yMg3G4ZB5fxq6U8FRRJ4F4aKnXkdlEYdHZr05wj7J8U+VFFJjQe0V9xizMxmSEJuMxqG+pI73ZrJCsHocDGfOut8ZbZvfC7DaQG233AgeADSgKKKaERq8d6P7Qknl2zG3/pN0+3Pbj3hcDb/AFCb/wDTtRRTfgSFjvd47ZI/oxf/ALxUkoorDNIKKKKQwooooAKKKKAP/9k="
          alt="RNSIT Logo"
          className="logo"
        />
        <h1></h1>
        <p>RNS Institute of Technology</p>
        <p>CHANNASANDRA, Bangalore - 560037</p>
        <p>https://www.rnsrit.ac.in/</p>
        <div className="notice-box">
          <h3>Notice Board</h3>
          <p>Welcome to the preview of the new mobile-friendly parent portal</p>
        </div>
      </div>

      <div className="right-panel">
        <img
          src="https://cdn-icons-png.flaticon.com/512/1077/1077012.png"
          alt="Teacher Icon"
          className="student-icon"
        />
        <h2>Teacher Login</h2>
        <form className="login-form" onSubmit={handleLogin}>
          <label>Teacher ID</label>
          <input
            type="text"
            placeholder="Enter your Teacher ID"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
          />

          <label>Password</label>
          <input
            type="password"
            placeholder="Enter your Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <button type="submit">LOGIN</button>
          {error && <p className="error-message">{error}</p>}
        </form>
      </div>
    </div>
  );
};

export default TeacherLogin;
